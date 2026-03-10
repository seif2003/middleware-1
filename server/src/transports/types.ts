/**
 * Transport interface — abstraction over TCP sockets and serial ports.
 * Both TCP and RS232 transports implement this.
 */

import { EventEmitter } from 'node:events'

export interface TransportConfig {
  type: 'TCP' | 'RS232'
  // TCP
  host?: string
  port?: number
  mode?: 'client' | 'server'
  // RS232
  comPort?: string
  baudRate?: number
  dataBits?: number
  stopBits?: number
  parity?: string
}

export interface TransportEvents {
  data: (data: Buffer) => void
  error: (error: Error) => void
  close: () => void
  connect: () => void
  clientConnect: (clientId: string) => void
  clientDisconnect: (clientId: string) => void
}

export abstract class Transport extends EventEmitter {
  abstract connect(): Promise<void>
  abstract disconnect(): Promise<void>
  abstract send(data: Buffer, clientId?: string): void
  abstract isConnected(): boolean
}
