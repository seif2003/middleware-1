/**
 * Middleware Engine
 *
 * Orchestrates instrument connections, protocol handlers, and data persistence.
 * Similar in concept to Data Innovations' Instrument Manager / EVM.
 *
 * Responsibilities:
 *   - Load instrument configurations from Supabase
 *   - Create transport + protocol handler pairs for each instrument
 *   - Route results from instruments to Supabase
 *   - Route orders from Supabase to instruments
 *   - Maintain channel state and connection status
 *   - Log all protocol messages for audit
 *   - Emit real-time events via WebSocket for the frontend monitor
 */

import { EventEmitter } from 'node:events'
import { getDb } from './db.js'
import { ASTMProtocol, type ASTMSession, type ASTMResult as ASTMResultRecord } from './protocols/astm.js'
import { HL7Protocol, type HL7Message, extractResults } from './protocols/hl7.js'
import { TCPTransport } from './transports/tcp.js'
import { SerialTransport } from './transports/serial.js'
import type { Transport, TransportConfig } from './transports/types.js'

// ─── Types ───────────────────────────────────────────────────────────────────

export interface InstrumentConfig {
  id: string
  name: string
  model: string | null
  serial_number: string | null
  protocol: 'ASTM' | 'HL7'
  transport: 'TCP' | 'RS232'
  host: string | null
  port: number | null
  mode: 'client' | 'server' | null
  com_port: string | null
  baud_rate: number
  data_bits: number
  stop_bits: number
  parity: string
  enabled: boolean
}

export interface ChannelConfig {
  id: string
  instrument_id: string
  channel_number: number
  name: string | null
  direction: 'bidirectional' | 'host_to_instrument' | 'instrument_to_host'
  status: string
}

export interface InstrumentConnection {
  config: InstrumentConfig
  transport: Transport
  protocol: ASTMProtocol | HL7Protocol
  channels: ChannelConfig[]
  status: 'connecting' | 'connected' | 'disconnected' | 'error'
  lastError?: string
}

export interface EngineEvent {
  type: 'status' | 'result' | 'message' | 'error' | 'connection'
  instrumentId: string
  instrumentName: string
  timestamp: string
  data: unknown
}

// ─── Engine ──────────────────────────────────────────────────────────────────

export class Engine extends EventEmitter {
  private connections = new Map<string, InstrumentConnection>()
  private running = false

  async start(): Promise<void> {
    if (this.running) return
    this.running = true
    console.log('[Engine] Starting middleware engine...')

    // Load enabled instruments from DB
    const db = getDb()
    const { data: instruments, error } = await db
      .from('instruments')
      .select('*')
      .eq('enabled', true)

    if (error) {
      console.error('[Engine] Failed to load instruments:', error.message)
      return
    }

    console.log(`[Engine] Found ${instruments?.length ?? 0} enabled instruments`)

    for (const inst of instruments || []) {
      await this.addInstrument(inst)
    }
  }

  async stop(): Promise<void> {
    console.log('[Engine] Stopping...')
    for (const [id] of this.connections) {
      await this.removeInstrument(id)
    }
    this.running = false
  }

  async addInstrument(config: InstrumentConfig): Promise<void> {
    if (this.connections.has(config.id)) {
      await this.removeInstrument(config.id)
    }

    console.log(`[Engine] Adding instrument: ${config.name} (${config.protocol}/${config.transport})`)

    // Load channels
    const db = getDb()
    const { data: channels } = await db
      .from('channels')
      .select('*')
      .eq('instrument_id', config.id)
      .order('channel_number')

    // Create transport
    const transportConfig: TransportConfig = {
      type: config.transport,
      host: config.host || undefined,
      port: config.port || undefined,
      mode: config.mode || undefined,
      comPort: config.com_port || undefined,
      baudRate: config.baud_rate,
      dataBits: config.data_bits,
      stopBits: config.stop_bits,
      parity: config.parity,
    }

    const transport: Transport =
      config.transport === 'TCP'
        ? new TCPTransport(transportConfig)
        : new SerialTransport(transportConfig)

    // Create protocol handler
    const sendRaw = (data: Buffer) => transport.send(data)
    const protocol =
      config.protocol === 'ASTM'
        ? new ASTMProtocol(sendRaw)
        : new HL7Protocol(sendRaw)

    const conn: InstrumentConnection = {
      config,
      transport,
      protocol,
      channels: channels || [],
      status: 'connecting',
    }

    this.connections.set(config.id, conn)

    // Wire up transport events
    transport.on('data', (data: Buffer) => {
      protocol.handleData(data)
    })

    transport.on('error', (err: Error) => {
      conn.lastError = err.message
      this.setStatus(config, conn, 'error', { message: err.message })
    })

    transport.on('close', () => {
      this.setStatus(config, conn, 'disconnected')
      // Auto-reconnect after 5 seconds if still enabled
      if (this.running && config.enabled) {
        setTimeout(() => this.reconnect(config.id), 5000)
      }
    })

    transport.on('connect', () => {
      // In server mode, 'connect' means "listening" — not a real instrument connection.
      // Only mark connected when a client actually connects (clientConnect).
      if (config.mode !== 'server') {
        this.setStatus(config, conn, 'connected')
      }
    })

    transport.on('clientConnect', (clientId: string) => {
      this.setStatus(config, conn, 'connected', { clientId })
    })

    transport.on('clientDisconnect', (clientId: string) => {
      // Only mark disconnected when ALL clients have left
      const tcpTransport = transport as import('./transports/tcp.js').TCPTransport
      if (tcpTransport.clientCount === 0) {
        this.setStatus(config, conn, 'disconnected', { clientId })
      }
    })

    // Wire up protocol events
    if (protocol instanceof ASTMProtocol) {
      this.wireASTMEvents(config, protocol)
    } else {
      this.wireHL7Events(config, protocol)
    }

    // Log all frames
    protocol.on('frame', (direction: string, raw: Buffer) => {
      this.logMessage(config.id, direction === 'in' ? 'inbound' : 'outbound', config.protocol, raw)
    })

    // Connect
    try {
      await transport.connect()
    } catch (err) {
      conn.status = 'error'
      conn.lastError = err instanceof Error ? err.message : String(err)
      this.updateInstrumentStatus(config.id, 'error')
      console.error(`[Engine] Failed to connect ${config.name}:`, conn.lastError)
    }
  }

  private wireASTMEvents(config: InstrumentConfig, protocol: ASTMProtocol): void {
    protocol.on('session', async (session: ASTMSession) => {
      console.log(`[Engine] ASTM session received from ${config.name}`)

      for (const patient of session.patients) {
        for (const order of patient.orders) {
          for (const result of order.results) {
            await this.saveResult(config.id, {
              sample_id: order.order.specimenId,
              test_code: this.extractTestCode(result.universalTestId),
              test_name: result.universalTestId,
              value: result.value,
              unit: result.unit,
              reference_range: result.referenceRange,
              flags: result.resultAbnormalFlags,
              status: result.resultStatus === 'F' ? 'final' : 'pending',
              patient_id: patient.patient.patientId,
              patient_name: patient.patient.name,
              raw_message: JSON.stringify(result),
            })
          }
        }
      }

      this.emitEvent({
        type: 'result',
        instrumentId: config.id,
        instrumentName: config.name,
        timestamp: new Date().toISOString(),
        data: session,
      })
    })
  }

  private wireHL7Events(config: InstrumentConfig, protocol: HL7Protocol): void {
    protocol.on('message', async (msg: HL7Message) => {
      console.log(`[Engine] HL7 message received from ${config.name}: ${msg.header.messageType}`)

      const parsed = extractResults(msg)

      for (const obs of parsed.observations) {
        for (const obx of obs.results) {
          await this.saveResult(config.id, {
            sample_id: obs.request?.fillerOrderNumber || obs.request?.placerOrderNumber || '',
            test_code: this.extractTestCode(obx.observationIdentifier),
            test_name: obx.observationIdentifier,
            value: obx.observationValue,
            unit: obx.units,
            reference_range: obx.referenceRange,
            flags: obx.abnormalFlags,
            status: obx.observationResultStatus === 'F' ? 'final' : 'pending',
            patient_id: parsed.patient?.patientIdInternal || '',
            patient_name: parsed.patient?.patientName || '',
            raw_message: JSON.stringify(obx),
          })
        }
      }

      this.emitEvent({
        type: 'result',
        instrumentId: config.id,
        instrumentName: config.name,
        timestamp: new Date().toISOString(),
        data: parsed,
      })
    })
  }

  async removeInstrument(id: string): Promise<void> {
    const conn = this.connections.get(id)
    if (!conn) return

    console.log(`[Engine] Removing instrument: ${conn.config.name}`)
    try {
      await conn.transport.disconnect()
    } catch {
      // ignore disconnect errors
    }
    this.connections.delete(id)
    this.updateInstrumentStatus(id, 'disconnected')
  }

  private async reconnect(id: string): Promise<void> {
    const conn = this.connections.get(id)
    if (!conn || !this.running) return

    console.log(`[Engine] Reconnecting: ${conn.config.name}`)
    try {
      await conn.transport.connect()
    } catch (err) {
      console.error(`[Engine] Reconnect failed for ${conn.config.name}:`, err)
      // Will retry via close event
    }
  }

  // ─── Data Persistence ────────────────────────────────────────────────────

  private async saveResult(
    instrumentId: string,
    data: {
      sample_id: string
      test_code: string
      test_name: string
      value: string
      unit: string
      reference_range: string
      flags: string
      status: string
      patient_id: string
      patient_name: string
      raw_message: string
    }
  ): Promise<void> {
    const db = getDb()

    // Find the first channel for this instrument
    const conn = this.connections.get(instrumentId)
    const channelId = conn?.channels[0]?.id

    const { error } = await db.from('results').insert({
      instrument_id: instrumentId,
      channel_id: channelId || null,
      ...data,
    })

    if (error) {
      console.error('[Engine] Failed to save result:', error.message)
    }
  }

  private async logMessage(
    instrumentId: string,
    direction: 'inbound' | 'outbound',
    protocol: string,
    raw: Buffer
  ): Promise<void> {
    const db = getDb()
    await db.from('message_log').insert({
      instrument_id: instrumentId,
      direction,
      protocol,
      raw_data: raw.toString('hex'),
      frame_type: this.identifyFrameType(raw),
    }).then(({ error }) => {
      if (error) console.error('[Engine] Failed to log message:', error.message)
    })
  }

  /** Debounced status setter — avoids rapid connected/disconnected DB writes that cause UI flicker */
  private statusTimers = new Map<string, ReturnType<typeof setTimeout>>()

  private setStatus(
    config: InstrumentConfig,
    conn: InstrumentConnection,
    status: 'connected' | 'disconnected' | 'error',
    extra?: Record<string, unknown>,
  ): void {
    // Skip if status hasn't actually changed
    if (conn.status === status) return

    conn.status = status

    // Clear any pending debounce for this instrument
    const pending = this.statusTimers.get(config.id)
    if (pending) clearTimeout(pending)

    // Debounce the DB write by 500ms to absorb rapid connect/disconnect cycles
    this.statusTimers.set(
      config.id,
      setTimeout(() => {
        this.statusTimers.delete(config.id)
        this.updateInstrumentStatus(config.id, status)
        this.emitEvent({
          type: 'connection',
          instrumentId: config.id,
          instrumentName: config.name,
          timestamp: new Date().toISOString(),
          data: { status, ...extra },
        })
      }, 500),
    )
  }

  private async updateInstrumentStatus(id: string, status: string): Promise<void> {
    const db = getDb()
    await db
      .from('instruments')
      .update({ status, last_seen: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', id)
  }

  private extractTestCode(universalTestId: string): string {
    // ASTM: ^^^TEST_CODE or HL7: CODE^Name
    const parts = universalTestId.split('^')
    return parts.find((p) => p.length > 0) || universalTestId
  }

  private identifyFrameType(raw: Buffer): string {
    if (raw.length === 0) return 'empty'
    const first = raw[0]
    switch (first) {
      case 0x05: return 'ENQ'
      case 0x06: return 'ACK'
      case 0x15: return 'NAK'
      case 0x04: return 'EOT'
      case 0x02: return 'STX'
      case 0x0b: return 'MLLP'
      default: return 'DATA'
    }
  }

  private emitEvent(event: EngineEvent): void {
    this.emit('event', event)
  }

  // ─── Public API Methods ──────────────────────────────────────────────────

  getStatus(): {
    running: boolean
    instruments: {
      id: string
      name: string
      protocol: string
      transport: string
      status: string
      lastError?: string
    }[]
  } {
    const instruments = Array.from(this.connections.values()).map((conn) => ({
      id: conn.config.id,
      name: conn.config.name,
      protocol: conn.config.protocol,
      transport: conn.config.transport,
      status: conn.status,
      lastError: conn.lastError,
    }))

    return { running: this.running, instruments }
  }

  async sendOrder(
    instrumentId: string,
    patientId: string,
    patientName: string,
    sampleId: string,
    testCodes: string[]
  ): Promise<void> {
    const conn = this.connections.get(instrumentId)
    if (!conn) throw new Error('Instrument not found')
    if (conn.status !== 'connected') throw new Error('Instrument not connected')

    if (conn.protocol instanceof ASTMProtocol) {
      // Build ASTM records
      const { buildHeaderRecord, buildPatientRecord, buildOrderRecord, buildTerminatorRecord } =
        await import('./protocols/astm.js')
      const records = [
        buildHeaderRecord(conn.config.name),
        buildPatientRecord(1, patientId, patientName),
        ...testCodes.map((tc, i) => buildOrderRecord(i + 1, sampleId, tc)),
        buildTerminatorRecord(),
      ]
      await conn.protocol.sendRecords(records)
    } else if (conn.protocol instanceof HL7Protocol) {
      conn.protocol.sendOrder(
        'MIDDLEWARE',
        'LAB',
        patientId,
        patientName,
        sampleId,
        testCodes
      )
    }

    // Update order status in DB
    const db = getDb()
    await db
      .from('orders')
      .update({ status: 'sent', sent_at: new Date().toISOString() })
      .eq('instrument_id', instrumentId)
      .eq('sample_id', sampleId)
      .eq('status', 'pending')
  }

  getConnection(instrumentId: string): InstrumentConnection | undefined {
    return this.connections.get(instrumentId)
  }
}
