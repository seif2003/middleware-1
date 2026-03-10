/**
 * TCP Transport
 *
 * Supports two modes:
 *   - client: connects to a remote instrument (outbound TCP)
 *   - server: listens for incoming connections from instruments (inbound TCP)
 *
 * In server mode, multiple instruments can connect simultaneously.
 * Each client is identified by a unique clientId (ip:port).
 */

import net from 'node:net'
import { Transport, type TransportConfig } from './types.js'

export class TCPTransport extends Transport {
  private socket: net.Socket | null = null
  private server: net.Server | null = null
  private clients = new Map<string, net.Socket>()
  private connected = false

  get clientCount(): number {
    return this.clients.size
  }

  constructor(private config: TransportConfig) {
    super()
  }

  async connect(): Promise<void> {
    if (this.config.mode === 'server') {
      return this.startServer()
    } else {
      return this.connectClient()
    }
  }

  private connectClient(): Promise<void> {
    return new Promise((resolve, reject) => {
      const host = this.config.host || '127.0.0.1'
      const port = this.config.port || 9600

      this.socket = new net.Socket()

      this.socket.on('connect', () => {
        this.connected = true
        this.emit('connect')
        resolve()
      })

      this.socket.on('data', (data) => {
        this.emit('data', data)
      })

      this.socket.on('error', (err) => {
        this.emit('error', err)
        if (!this.connected) reject(err)
      })

      this.socket.on('close', () => {
        this.connected = false
        this.emit('close')
      })

      this.socket.connect(port, host)
    })
  }

  private startServer(): Promise<void> {
    return new Promise((resolve, reject) => {
      const port = this.config.port || 9600
      const host = this.config.host || '0.0.0.0'

      this.server = net.createServer((socket) => {
        const clientId = `${socket.remoteAddress}:${socket.remotePort}`
        this.clients.set(clientId, socket)
        this.connected = true
        this.emit('clientConnect', clientId)

        socket.on('data', (data) => {
          // Tag the data with the clientId so the engine knows which instrument sent it
          this.emit('data', data, clientId)
        })

        socket.on('error', (err) => {
          this.emit('error', err)
        })

        socket.on('close', () => {
          this.clients.delete(clientId)
          this.emit('clientDisconnect', clientId)
          if (this.clients.size === 0) {
            this.connected = false
          }
        })
      })

      this.server.on('error', (err) => {
        this.emit('error', err)
        reject(err)
      })

      this.server.listen(port, host, () => {
        this.emit('connect')
        resolve()
      })
    })
  }

  async disconnect(): Promise<void> {
    if (this.socket) {
      this.socket.destroy()
      this.socket = null
    }
    if (this.server) {
      for (const [, client] of this.clients) {
        client.destroy()
      }
      this.clients.clear()
      await new Promise<void>((resolve) => {
        this.server!.close(() => resolve())
      })
      this.server = null
    }
    this.connected = false
  }

  send(data: Buffer, clientId?: string): void {
    if (this.config.mode === 'server') {
      if (clientId && this.clients.has(clientId)) {
        this.clients.get(clientId)!.write(data)
      } else {
        // Broadcast to all clients
        for (const [, client] of this.clients) {
          client.write(data)
        }
      }
    } else if (this.socket) {
      this.socket.write(data)
    }
  }

  isConnected(): boolean {
    return this.connected
  }

  getClients(): string[] {
    return Array.from(this.clients.keys())
  }
}
