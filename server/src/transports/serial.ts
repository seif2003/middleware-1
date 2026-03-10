/**
 * RS232 Serial Transport
 *
 * Uses the `serialport` npm package for serial communication.
 * If serialport is not installed, the transport will emit an error on connect.
 *
 * Typical lab instrument RS232 settings:
 *   Baud rate: 9600 (some use 2400, 4800, 19200, 38400, 115200)
 *   Data bits: 8 (some older instruments use 7)
 *   Stop bits: 1
 *   Parity: none (some use even)
 *   Flow control: none or hardware (RTS/CTS)
 */

import { Transport, type TransportConfig } from './types.js'

export class SerialTransport extends Transport {
  private port: any = null
  private connected = false

  constructor(private config: TransportConfig) {
    super()
  }

  async connect(): Promise<void> {
    let SerialPort: any
    try {
      const mod = await import('serialport')
      SerialPort = mod.SerialPort
    } catch {
      throw new Error(
        'serialport package not installed. Run: npm install serialport'
      )
    }

    const comPort = this.config.comPort
    if (!comPort) throw new Error('COM port not specified')

    return new Promise((resolve, reject) => {
      this.port = new SerialPort({
        path: comPort,
        baudRate: this.config.baudRate || 9600,
        dataBits: (this.config.dataBits || 8) as 5 | 6 | 7 | 8,
        stopBits: (this.config.stopBits || 1) as 1 | 1.5 | 2,
        parity: (this.config.parity || 'none') as 'none' | 'even' | 'odd' | 'mark' | 'space',
        autoOpen: false,
      })

      this.port.on('data', (data: Buffer) => {
        this.emit('data', data)
      })

      this.port.on('error', (err: Error) => {
        this.emit('error', err)
      })

      this.port.on('close', () => {
        this.connected = false
        this.emit('close')
      })

      this.port.open((err: Error | null) => {
        if (err) {
          reject(err)
          return
        }
        this.connected = true
        this.emit('connect')
        resolve()
      })
    })
  }

  async disconnect(): Promise<void> {
    if (this.port && this.port.isOpen) {
      return new Promise((resolve) => {
        this.port.close(() => {
          this.connected = false
          resolve()
        })
      })
    }
    this.connected = false
  }

  send(data: Buffer): void {
    if (this.port && this.port.isOpen) {
      this.port.write(data)
    }
  }

  isConnected(): boolean {
    return this.connected
  }

  /**
   * List available serial ports on the system.
   */
  static async listPorts(): Promise<{ path: string; manufacturer?: string }[]> {
    try {
      const mod = await import('serialport')
      const SerialPort = mod.SerialPort
      return await SerialPort.list()
    } catch {
      return []
    }
  }
}
