/**
 * ASTM E1381 Low Level Protocol (LLP) + E1394 Record Parser
 *
 * Handles the frame-level communication protocol used by clinical laboratory
 * instruments. Supports both host and instrument roles.
 *
 * LLP Control Characters:
 *   ENQ (0x05) - Request to transmit
 *   STX (0x02) - Start of frame
 *   ETX (0x03) - End of frame (last frame)
 *   ETB (0x17) - End of intermediate frame
 *   EOT (0x04) - End of transmission
 *   ACK (0x06) - Positive acknowledge
 *   NAK (0x15) - Negative acknowledge
 *
 * Frame format: STX FN DATA ETX/ETB CS CR LF
 *   FN = frame number (1-7, wraps)
 *   CS = checksum (2 hex chars, sum of bytes from FN through ETX, mod 256)
 */

import { EventEmitter } from 'node:events'

// Control characters
export const ENQ = 0x05
export const STX = 0x02
export const ETX = 0x03
export const ETB = 0x17
export const EOT = 0x04
export const ACK = 0x06
export const NAK = 0x15
export const CR = 0x0d
export const LF = 0x0a

// ASTM record types
export type ASTMRecordType = 'H' | 'P' | 'O' | 'R' | 'C' | 'Q' | 'L' | 'M' | 'S'

export interface ASTMHeader {
  type: 'H'
  delimiters: string
  senderName: string
  senderVersion: string
  receiverName: string
  processingId: string
  versionNumber: string
  timestamp: string
}

export interface ASTMPatient {
  type: 'P'
  sequence: number
  practiceId: string
  labId: string
  patientId: string
  name: string
  birthdate: string
  sex: string
  race: string
  address: string
  phone: string
  attendingPhysician: string
}

export interface ASTMOrder {
  type: 'O'
  sequence: number
  specimenId: string
  instrumentSpecimenId: string
  universalTestId: string
  priority: string
  requestedDate: string
  collectionDate: string
  collectionEndDate: string
  collectionVolume: string
  collectorId: string
  actionCode: string
  dangerCode: string
  clinicalInfo: string
  specimenReceivedDate: string
  specimenDescriptor: string
  orderingPhysician: string
  physicianPhone: string
  userField1: string
  userField2: string
  labField1: string
  labField2: string
  resultReportDate: string
  instrumentCharge: string
  instrumentSectionId: string
  reportType: string
}

export interface ASTMResult {
  type: 'R'
  sequence: number
  universalTestId: string
  value: string
  unit: string
  referenceRange: string
  resultAbnormalFlags: string
  natureOfAbnormality: string
  resultStatus: string
  dateOfChange: string
  operatorId: string
  startedDate: string
  completedDate: string
  instrumentId: string
}

export interface ASTMComment {
  type: 'C'
  sequence: number
  source: string
  text: string
  commentType: string
}

export interface ASTMTerminator {
  type: 'L'
  sequence: number
  terminationCode: string
}

export interface ASTMQuery {
  type: 'Q'
  sequence: number
  startingRange: string
  endingRange: string
  universalTestId: string
  natureOfRequest: string
  requestedDate: string
  beginRequestDate: string
  endRequestDate: string
  requestingPhysician: string
  requestingPhysicianPhone: string
  userField1: string
  userField2: string
  requestInformationStatus: string
}

export type ASTMRecord =
  | ASTMHeader
  | ASTMPatient
  | ASTMOrder
  | ASTMResult
  | ASTMComment
  | ASTMTerminator
  | ASTMQuery

export interface ASTMSession {
  header?: ASTMHeader
  patients: {
    patient: ASTMPatient
    orders: {
      order: ASTMOrder
      results: ASTMResult[]
      comments: ASTMComment[]
    }[]
  }[]
  terminator?: ASTMTerminator
}

// ─── Checksum ────────────────────────────────────────────────────────────────

export function computeChecksum(data: Buffer): string {
  let sum = 0
  for (const byte of data) {
    sum = (sum + byte) & 0xff
  }
  return sum.toString(16).toUpperCase().padStart(2, '0')
}

export function verifyChecksum(frame: Buffer): boolean {
  // Frame: STX FN...DATA ETX/ETB CS CR LF
  // Checksum is over bytes from FN (index 1) through ETX/ETB
  const etxIdx = frame.indexOf(ETX, 1)
  const etbIdx = frame.indexOf(ETB, 1)
  const endIdx = etxIdx >= 0 ? etxIdx : etbIdx
  if (endIdx < 0) return false

  const checksumData = frame.subarray(1, endIdx + 1)
  const expected = computeChecksum(checksumData)
  const actual = frame.subarray(endIdx + 1, endIdx + 3).toString('ascii')
  return expected === actual.toUpperCase()
}

// ─── Frame Builder ───────────────────────────────────────────────────────────

export function buildFrame(data: string, frameNumber: number, isLast: boolean): Buffer {
  const fn = (frameNumber % 7) + 1
  const endChar = isLast ? ETX : ETB
  const content = Buffer.from(`${fn}${data}`, 'ascii')
  const endBuf = Buffer.from([endChar])
  const checksumData = Buffer.concat([content, endBuf])
  const cs = computeChecksum(checksumData)

  return Buffer.concat([
    Buffer.from([STX]),
    checksumData,
    Buffer.from(cs, 'ascii'),
    Buffer.from([CR, LF]),
  ])
}

// ─── Record Parser (E1394) ───────────────────────────────────────────────────

const DEFAULT_FIELD_SEP = '|'
const DEFAULT_COMP_SEP = '^'
const DEFAULT_REPEAT_SEP = '\\'
const DEFAULT_ESCAPE = '&'

function splitFields(record: string, sep = DEFAULT_FIELD_SEP): string[] {
  return record.split(sep)
}

function splitComponents(field: string, sep = DEFAULT_COMP_SEP): string[] {
  return field.split(sep)
}

export function parseRecord(line: string): ASTMRecord | null {
  if (!line || line.length < 2) return null

  const type = line[0] as ASTMRecordType
  const fields = splitFields(line)

  switch (type) {
    case 'H':
      return parseHeader(fields)
    case 'P':
      return parsePatient(fields)
    case 'O':
      return parseOrder(fields)
    case 'R':
      return parseResult(fields)
    case 'C':
      return parseComment(fields)
    case 'L':
      return parseTerminator(fields)
    case 'Q':
      return parseQuery(fields)
    default:
      return null
  }
}

function f(fields: string[], idx: number): string {
  return fields[idx] ?? ''
}

function parseHeader(fields: string[]): ASTMHeader {
  return {
    type: 'H',
    delimiters: f(fields, 1) || '\\^&',
    senderName: f(fields, 4),
    senderVersion: f(fields, 5),
    receiverName: f(fields, 9),
    processingId: f(fields, 11),
    versionNumber: f(fields, 12),
    timestamp: f(fields, 13),
  }
}

function parsePatient(fields: string[]): ASTMPatient {
  return {
    type: 'P',
    sequence: parseInt(f(fields, 1)) || 1,
    practiceId: f(fields, 2),
    labId: f(fields, 3),
    patientId: f(fields, 4),
    name: f(fields, 5),
    birthdate: f(fields, 7),
    sex: f(fields, 8),
    race: f(fields, 9),
    address: f(fields, 10),
    phone: f(fields, 13),
    attendingPhysician: f(fields, 14),
  }
}

function parseOrder(fields: string[]): ASTMOrder {
  return {
    type: 'O',
    sequence: parseInt(f(fields, 1)) || 1,
    specimenId: f(fields, 2),
    instrumentSpecimenId: f(fields, 3),
    universalTestId: f(fields, 4),
    priority: f(fields, 5),
    requestedDate: f(fields, 6),
    collectionDate: f(fields, 7),
    collectionEndDate: f(fields, 8),
    collectionVolume: f(fields, 9),
    collectorId: f(fields, 10),
    actionCode: f(fields, 11),
    dangerCode: f(fields, 12),
    clinicalInfo: f(fields, 13),
    specimenReceivedDate: f(fields, 14),
    specimenDescriptor: f(fields, 15),
    orderingPhysician: f(fields, 16),
    physicianPhone: f(fields, 17),
    userField1: f(fields, 18),
    userField2: f(fields, 19),
    labField1: f(fields, 20),
    labField2: f(fields, 21),
    resultReportDate: f(fields, 22),
    instrumentCharge: f(fields, 23),
    instrumentSectionId: f(fields, 24),
    reportType: f(fields, 25),
  }
}

function parseResult(fields: string[]): ASTMResult {
  return {
    type: 'R',
    sequence: parseInt(f(fields, 1)) || 1,
    universalTestId: f(fields, 2),
    value: f(fields, 3),
    unit: f(fields, 4),
    referenceRange: f(fields, 5),
    resultAbnormalFlags: f(fields, 6),
    natureOfAbnormality: f(fields, 7),
    resultStatus: f(fields, 8),
    dateOfChange: f(fields, 9),
    operatorId: f(fields, 10),
    startedDate: f(fields, 11),
    completedDate: f(fields, 12),
    instrumentId: f(fields, 13),
  }
}

function parseComment(fields: string[]): ASTMComment {
  return {
    type: 'C',
    sequence: parseInt(f(fields, 1)) || 1,
    source: f(fields, 2),
    text: f(fields, 3),
    commentType: f(fields, 4),
  }
}

function parseTerminator(fields: string[]): ASTMTerminator {
  return {
    type: 'L',
    sequence: parseInt(f(fields, 1)) || 1,
    terminationCode: f(fields, 2) || 'N',
  }
}

function parseQuery(fields: string[]): ASTMQuery {
  return {
    type: 'Q',
    sequence: parseInt(f(fields, 1)) || 1,
    startingRange: f(fields, 2),
    endingRange: f(fields, 3),
    universalTestId: f(fields, 4),
    natureOfRequest: f(fields, 5),
    requestedDate: f(fields, 6),
    beginRequestDate: f(fields, 7),
    endRequestDate: f(fields, 8),
    requestingPhysician: f(fields, 9),
    requestingPhysicianPhone: f(fields, 10),
    userField1: f(fields, 11),
    userField2: f(fields, 12),
    requestInformationStatus: f(fields, 13),
  }
}

// ─── Record Builder (E1394) ──────────────────────────────────────────────────

export function buildHeaderRecord(sender: string, receiver?: string): string {
  const ts = formatASTMDate(new Date())
  return `H|\\^&|||${sender}||||||||E1394-97|${ts}`
}

export function buildPatientRecord(seq: number, patientId: string, name: string): string {
  return `P|${seq}|||${patientId}|${name}`
}

export function buildOrderRecord(
  seq: number,
  specimenId: string,
  testId: string,
  priority = 'R'
): string {
  const ts = formatASTMDate(new Date())
  return `O|${seq}|${specimenId}||^^^${testId}|${priority}|${ts}`
}

export function buildResultRecord(
  seq: number,
  testId: string,
  value: string,
  unit: string,
  refRange: string,
  flags: string,
  status: string
): string {
  const ts = formatASTMDate(new Date())
  return `R|${seq}|^^^${testId}|${value}|${unit}|${refRange}|${flags}||${status}|${ts}`
}

export function buildTerminatorRecord(): string {
  return 'L|1|N'
}

function formatASTMDate(d: Date): string {
  return (
    d.getFullYear().toString() +
    (d.getMonth() + 1).toString().padStart(2, '0') +
    d.getDate().toString().padStart(2, '0') +
    d.getHours().toString().padStart(2, '0') +
    d.getMinutes().toString().padStart(2, '0') +
    d.getSeconds().toString().padStart(2, '0')
  )
}

// ─── Session Assembler ───────────────────────────────────────────────────────

export function assembleSession(records: ASTMRecord[]): ASTMSession {
  const session: ASTMSession = { patients: [] }
  let currentPatient: ASTMSession['patients'][0] | null = null
  let currentOrder: ASTMSession['patients'][0]['orders'][0] | null = null

  for (const rec of records) {
    switch (rec.type) {
      case 'H':
        session.header = rec
        break
      case 'P':
        currentPatient = { patient: rec, orders: [] }
        session.patients.push(currentPatient)
        currentOrder = null
        break
      case 'O':
        currentOrder = { order: rec, results: [], comments: [] }
        if (currentPatient) {
          currentPatient.orders.push(currentOrder)
        }
        break
      case 'R':
        if (currentOrder) {
          currentOrder.results.push(rec)
        }
        break
      case 'C':
        if (currentOrder) {
          currentOrder.comments.push(rec)
        }
        break
      case 'L':
        session.terminator = rec
        break
    }
  }

  return session
}

// ─── ASTM LLP State Machine ─────────────────────────────────────────────────

type LLPState = 'idle' | 'wait_ack' | 'receiving' | 'sending'

export interface ASTMProtocolEvents {
  session: (session: ASTMSession) => void
  record: (record: ASTMRecord) => void
  error: (error: Error) => void
  frame: (direction: 'in' | 'out', raw: Buffer) => void
  stateChange: (state: LLPState) => void
}

export class ASTMProtocol extends EventEmitter {
  private state: LLPState = 'idle'
  private frameBuffer = Buffer.alloc(0)
  private records: ASTMRecord[] = []
  private frameNumber = 0
  private sendQueue: string[] = []
  private sendCallback: (() => void) | null = null

  constructor(private sendRaw: (data: Buffer) => void) {
    super()
  }

  getState(): LLPState {
    return this.state
  }

  /**
   * Feed raw bytes from the transport layer into the protocol handler.
   */
  handleData(data: Buffer): void {
    for (const byte of data) {
      this.processByte(byte)
    }
  }

  private processByte(byte: number): void {
    switch (this.state) {
      case 'idle':
        if (byte === ENQ) {
          // Instrument wants to send data
          this.records = []
          this.sendRaw(Buffer.from([ACK]))
          this.emit('frame', 'out', Buffer.from([ACK]))
          this.setState('receiving')
        } else if (byte === ACK) {
          // Our ENQ was acknowledged, start sending frames
          this.setState('sending')
          this.sendNextFrame()
        } else if (byte === NAK) {
          // Our ENQ was rejected
          this.emit('error', new Error('ENQ rejected by remote'))
          this.setState('idle')
        }
        break

      case 'receiving':
        if (byte === STX) {
          this.frameBuffer = Buffer.from([STX])
        } else if (byte === EOT) {
          // Transmission complete
          this.emit('frame', 'in', Buffer.from([EOT]))
          const session = assembleSession(this.records)
          this.emit('session', session)
          this.records = []
          this.setState('idle')
        } else if (this.frameBuffer.length > 0) {
          this.frameBuffer = Buffer.concat([this.frameBuffer, Buffer.from([byte])])

          // Check if frame is complete: ends with CR LF
          if (
            byte === LF &&
            this.frameBuffer.length > 5 &&
            this.frameBuffer[this.frameBuffer.length - 2] === CR
          ) {
            this.processFrame(this.frameBuffer)
            this.frameBuffer = Buffer.alloc(0)
          }
        }
        break

      case 'sending':
      case 'wait_ack':
        if (byte === ACK) {
          this.sendNextFrame()
        } else if (byte === NAK) {
          // Resend last frame or abort
          this.emit('error', new Error('NAK received during send'))
          this.sendRaw(Buffer.from([EOT]))
          this.emit('frame', 'out', Buffer.from([EOT]))
          this.sendQueue = []
          this.setState('idle')
          this.sendCallback?.()
          this.sendCallback = null
        }
        break
    }
  }

  private processFrame(frame: Buffer): void {
    this.emit('frame', 'in', frame)

    if (!verifyChecksum(frame)) {
      this.sendRaw(Buffer.from([NAK]))
      this.emit('frame', 'out', Buffer.from([NAK]))
      this.emit('error', new Error('Checksum error'))
      return
    }

    // Send ACK
    this.sendRaw(Buffer.from([ACK]))
    this.emit('frame', 'out', Buffer.from([ACK]))

    // Extract data between STX+FN and ETX/ETB
    const etxIdx = frame.indexOf(ETX, 1)
    const etbIdx = frame.indexOf(ETB, 1)
    const endIdx = etxIdx >= 0 ? etxIdx : etbIdx
    if (endIdx < 0) return

    // Data starts after STX (0) and frame number (1), i.e. index 2
    const data = frame.subarray(2, endIdx).toString('ascii')

    // Data may contain multiple records separated by CR
    const lines = data.split('\r').filter((l) => l.length > 0)
    for (const line of lines) {
      const record = parseRecord(line)
      if (record) {
        this.records.push(record)
        this.emit('record', record)
      }
    }
  }

  /**
   * Queue records for transmission and initiate the send sequence.
   */
  async sendRecords(records: string[]): Promise<void> {
    return new Promise<void>((resolve) => {
      this.sendQueue = [...records]
      this.sendCallback = resolve
      this.frameNumber = 0

      // Initiate: send ENQ
      this.sendRaw(Buffer.from([ENQ]))
      this.emit('frame', 'out', Buffer.from([ENQ]))
      this.setState('wait_ack')
    })
  }

  private sendNextFrame(): void {
    if (this.sendQueue.length === 0) {
      // Done sending
      this.sendRaw(Buffer.from([EOT]))
      this.emit('frame', 'out', Buffer.from([EOT]))
      this.setState('idle')
      this.sendCallback?.()
      this.sendCallback = null
      return
    }

    const record = this.sendQueue.shift()!
    const isLast = this.sendQueue.length === 0
    const frame = buildFrame(record, this.frameNumber, isLast)
    this.frameNumber++
    this.sendRaw(frame)
    this.emit('frame', 'out', frame)
    this.setState('wait_ack')
  }

  private setState(state: LLPState): void {
    this.state = state
    this.emit('stateChange', state)
  }
}
