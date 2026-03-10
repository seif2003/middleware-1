/**
 * Middleware Engine – Entry Point
 *
 * Starts the engine and exposes:
 *   • HTTP REST API on ENGINE_PORT (default 4000)
 *     GET  /status
 *     GET  /instruments
 *     POST /instruments/:id/connect
 *     POST /instruments/:id/disconnect
 *     POST /instruments/:id/orders
 *   • WebSocket for real-time monitoring on the same port (/ws)
 */

import http from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'
import { Engine } from './engine.js'

const PORT = Number(process.env.ENGINE_PORT) || 4000

// ─── Engine instance ─────────────────────────────────────────────────────────

const engine = new Engine()

// ─── HTTP API ────────────────────────────────────────────────────────────────

function parsePath(url: string | undefined): { path: string; segments: string[] } {
  const path = (url || '/').split('?')[0]
  const segments = path.split('/').filter(Boolean)
  return { path, segments }
}

function json(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  })
  res.end(JSON.stringify(body))
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks).toString()))
    req.on('error', reject)
  })
}

const server = http.createServer(async (req, res) => {
  const method = req.method || 'GET'
  const { path, segments } = parsePath(req.url)

  // CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    })
    return res.end()
  }

  try {
    // GET /status
    if (method === 'GET' && path === '/status') {
      return json(res, 200, engine.getStatus())
    }

    // GET /instruments  (live status of connected instruments)
    if (method === 'GET' && path === '/instruments') {
      return json(res, 200, engine.getStatus().instruments)
    }

    // POST /instruments/:id/connect
    if (method === 'POST' && segments[0] === 'instruments' && segments[2] === 'connect') {
      const id = segments[1]
      const { getDb } = await import('./db.js')
      const db = getDb()
      const { data: inst, error } = await db.from('instruments').select('*').eq('id', id).single()
      if (error || !inst) return json(res, 404, { error: 'Instrument not found' })
      await engine.addInstrument(inst)
      return json(res, 200, { ok: true })
    }

    // POST /instruments/:id/disconnect
    if (method === 'POST' && segments[0] === 'instruments' && segments[2] === 'disconnect') {
      await engine.removeInstrument(segments[1])
      return json(res, 200, { ok: true })
    }

    // POST /instruments/:id/orders   { patientId, patientName, sampleId, testCodes }
    if (method === 'POST' && segments[0] === 'instruments' && segments[2] === 'orders') {
      const body = JSON.parse(await readBody(req))
      await engine.sendOrder(
        segments[1],
        body.patientId,
        body.patientName,
        body.sampleId,
        body.testCodes
      )
      return json(res, 200, { ok: true })
    }

    json(res, 404, { error: 'Not found' })
  } catch (err) {
    console.error('[API]', err)
    json(res, 500, { error: err instanceof Error ? err.message : String(err) })
  }
})

// ─── WebSocket ───────────────────────────────────────────────────────────────

const wss = new WebSocketServer({ server, path: '/ws' })
const clients = new Set<WebSocket>()

wss.on('connection', (ws) => {
  clients.add(ws)
  // Send current status on connect
  ws.send(JSON.stringify({ type: 'init', data: engine.getStatus() }))
  ws.on('close', () => clients.delete(ws))
})

function broadcast(data: unknown): void {
  const msg = JSON.stringify(data)
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) ws.send(msg)
  }
}

// Forward engine events to WebSocket clients
engine.on('event', (event) => broadcast(event))

// ─── Start ───────────────────────────────────────────────────────────────────

server.listen(PORT, async () => {
  console.log(`[Middleware Engine] API running on http://localhost:${PORT}`)
  console.log(`[Middleware Engine] WebSocket on ws://localhost:${PORT}/ws`)
  await engine.start()
  console.log('[Middleware Engine] Ready')
})

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n[Middleware Engine] Shutting down...')
  await engine.stop()
  server.close()
  process.exit(0)
})

process.on('SIGTERM', async () => {
  await engine.stop()
  server.close()
  process.exit(0)
})
