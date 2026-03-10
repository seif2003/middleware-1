/**
 * HL7 v2.x Protocol Implementation
 *
 * MLLP (Minimal Lower Layer Protocol) framing for TCP transport:
 *   Start Block:  0x0B (VT)
 *   End Block:    0x1C (FS) + 0x0D (CR)
 *
 * HL7 Message Structure:
 *   MSH - Message Header        (required)
 *   PID - Patient Identification
 *   PV1 - Patient Visit
 *   OBR - Observation Request
 *   OBX - Observation Result
 *   ORC - Common Order
 *   QRD - Query Definition
 *
 * Separators (defined in MSH.1-2):
 *   Field:        |
 *   Component:    ^
 *   Subcomponent: &
 *   Repetition:   ~
 *   Escape:       \
 */

import { EventEmitter } from 'node:events'

// MLLP framing bytes
export const VT = 0x0b   // Start block
export const FS = 0x1c   // End block
export const CR_BYTE = 0x0d   // Carriage return

// Default HL7 separators
export const FIELD_SEP = '|'
export const COMP_SEP = '^'
export const REP_SEP = '~'
export const ESC_CHAR = '\\'
export const SUBCOMP_SEP = '&'

// ─── Types ───────────────────────────────────────────────────────────────────

export interface HL7Segment {
  name: string
  fields: string[]
}

export interface HL7Message {
  raw: string
  segments: HL7Segment[]
  header: HL7MSH
}

export interface HL7MSH {
  fieldSeparator: string
  encodingCharacters: string
  sendingApplication: string
  sendingFacility: string
  receivingApplication: string
  receivingFacility: string
  dateTime: string
  security: string
  messageType: string
  messageControlId: string
  processingId: string
  versionId: string
}

export interface HL7PID {
  setId: string
  patientIdExternal: string
  patientIdInternal: string
  alternatePatientId: string
  patientName: string
  motherMaidenName: string
  dateOfBirth: string
  sex: string
  patientAlias: string
  race: string
  address: string
  countyCode: string
  phoneHome: string
  phoneBusiness: string
}

export interface HL7OBR {
  setId: string
  placerOrderNumber: string
  fillerOrderNumber: string
  universalServiceId: string
  priority: string
  requestedDateTime: string
  observationDateTime: string
  observationEndDateTime: string
  collectionVolume: string
  collectorIdentifier: string
  specimenActionCode: string
  dangerCode: string
  clinicalInfo: string
  specimenReceivedDateTime: string
  specimenSource: string
  orderingProvider: string
  resultStatus: string
}

export interface HL7OBX {
  setId: string
  valueType: string
  observationIdentifier: string
  observationSubId: string
  observationValue: string
  units: string
  referenceRange: string
  abnormalFlags: string
  probability: string
  natureOfAbnormalTest: string
  observationResultStatus: string
  dateLastObsNormalValues: string
  userDefinedAccessChecks: string
  dateTimeOfObservation: string
  producersId: string
  responsibleObserver: string
  observationMethod: string
}

export interface HL7ParsedResult {
  messageType: string
  messageControlId: string
  patient?: HL7PID
  observations: {
    request?: HL7OBR
    results: HL7OBX[]
  }[]
}

// ─── Message Parser ──────────────────────────────────────────────────────────

export function parseHL7Message(raw: string): HL7Message {
  const lines = raw.split('\r').filter((l) => l.length > 0)
  const segments: HL7Segment[] = []

  for (const line of lines) {
    const name = line.substring(0, 3)
    let fields: string[]

    if (name === 'MSH') {
      // MSH is special: MSH.1 is the field separator itself
      const sep = line[3] || FIELD_SEP
      fields = [sep, ...line.substring(4).split(sep)]
    } else {
      fields = line.split(FIELD_SEP)
    }

    segments.push({ name, fields })
  }

  const mshSeg = segments.find((s) => s.name === 'MSH')
  const header: HL7MSH = {
    fieldSeparator: mshSeg?.fields[0] || FIELD_SEP,
    encodingCharacters: mshSeg?.fields[1] || '^~\\&',
    sendingApplication: mshSeg?.fields[2] || '',
    sendingFacility: mshSeg?.fields[3] || '',
    receivingApplication: mshSeg?.fields[4] || '',
    receivingFacility: mshSeg?.fields[5] || '',
    dateTime: mshSeg?.fields[6] || '',
    security: mshSeg?.fields[7] || '',
    messageType: mshSeg?.fields[8] || '',
    messageControlId: mshSeg?.fields[9] || '',
    processingId: mshSeg?.fields[10] || '',
    versionId: mshSeg?.fields[11] || '',
  }

  return { raw, segments, header }
}

export function parseSegmentPID(seg: HL7Segment): HL7PID {
  const f = (i: number) => seg.fields[i] || ''
  return {
    setId: f(1),
    patientIdExternal: f(2),
    patientIdInternal: f(3),
    alternatePatientId: f(4),
    patientName: f(5),
    motherMaidenName: f(6),
    dateOfBirth: f(7),
    sex: f(8),
    patientAlias: f(9),
    race: f(10),
    address: f(11),
    countyCode: f(12),
    phoneHome: f(13),
    phoneBusiness: f(14),
  }
}

export function parseSegmentOBR(seg: HL7Segment): HL7OBR {
  const f = (i: number) => seg.fields[i] || ''
  return {
    setId: f(1),
    placerOrderNumber: f(2),
    fillerOrderNumber: f(3),
    universalServiceId: f(4),
    priority: f(5),
    requestedDateTime: f(6),
    observationDateTime: f(7),
    observationEndDateTime: f(8),
    collectionVolume: f(9),
    collectorIdentifier: f(10),
    specimenActionCode: f(11),
    dangerCode: f(12),
    clinicalInfo: f(13),
    specimenReceivedDateTime: f(14),
    specimenSource: f(15),
    orderingProvider: f(16),
    resultStatus: f(25),
  }
}

export function parseSegmentOBX(seg: HL7Segment): HL7OBX {
  const f = (i: number) => seg.fields[i] || ''
  return {
    setId: f(1),
    valueType: f(2),
    observationIdentifier: f(3),
    observationSubId: f(4),
    observationValue: f(5),
    units: f(6),
    referenceRange: f(7),
    abnormalFlags: f(8),
    probability: f(9),
    natureOfAbnormalTest: f(10),
    observationResultStatus: f(11),
    dateLastObsNormalValues: f(12),
    userDefinedAccessChecks: f(13),
    dateTimeOfObservation: f(14),
    producersId: f(15),
    responsibleObserver: f(16),
    observationMethod: f(17),
  }
}

export function extractResults(msg: HL7Message): HL7ParsedResult {
  const result: HL7ParsedResult = {
    messageType: msg.header.messageType,
    messageControlId: msg.header.messageControlId,
    observations: [],
  }

  let currentOBR: HL7OBR | undefined
  let currentOBXs: HL7OBX[] = []

  for (const seg of msg.segments) {
    switch (seg.name) {
      case 'PID':
        result.patient = parseSegmentPID(seg)
        break
      case 'OBR':
        if (currentOBR) {
          result.observations.push({ request: currentOBR, results: currentOBXs })
        }
        currentOBR = parseSegmentOBR(seg)
        currentOBXs = []
        break
      case 'OBX':
        currentOBXs.push(parseSegmentOBX(seg))
        break
    }
  }

  if (currentOBR) {
    result.observations.push({ request: currentOBR, results: currentOBXs })
  } else if (currentOBXs.length > 0) {
    result.observations.push({ results: currentOBXs })
  }

  return result
}

// ─── Message Builder ─────────────────────────────────────────────────────────

function hl7Date(d: Date): string {
  return (
    d.getFullYear().toString() +
    (d.getMonth() + 1).toString().padStart(2, '0') +
    d.getDate().toString().padStart(2, '0') +
    d.getHours().toString().padStart(2, '0') +
    d.getMinutes().toString().padStart(2, '0') +
    d.getSeconds().toString().padStart(2, '0')
  )
}

let msgCounter = 0
function nextControlId(): string {
  return `MSG${(++msgCounter).toString().padStart(6, '0')}`
}

export function buildMSH(
  sendingApp: string,
  sendingFacility: string,
  receivingApp: string,
  receivingFacility: string,
  messageType: string,
  controlId?: string
): string {
  const ts = hl7Date(new Date())
  const id = controlId || nextControlId()
  return `MSH|^~\\&|${sendingApp}|${sendingFacility}|${receivingApp}|${receivingFacility}|${ts}||${messageType}|${id}|P|2.5`
}

export function buildACK(originalMsg: HL7Message, ackCode = 'AA'): string {
  const msh = buildMSH(
    originalMsg.header.receivingApplication,
    originalMsg.header.receivingFacility,
    originalMsg.header.sendingApplication,
    originalMsg.header.sendingFacility,
    'ACK^' + originalMsg.header.messageType.split('^')[0],
  )
  const msa = `MSA|${ackCode}|${originalMsg.header.messageControlId}`
  return msh + '\r' + msa
}

export function buildORMOrder(
  sendingApp: string,
  facility: string,
  patientId: string,
  patientName: string,
  sampleId: string,
  testCodes: string[]
): string {
  const msh = buildMSH(sendingApp, facility, '', '', 'ORM^O01')
  const pid = `PID|1||${patientId}||${patientName}`
  const orc = `ORC|NW|${sampleId}`
  const obrs = testCodes.map(
    (tc, i) => `OBR|${i + 1}|${sampleId}||${tc}`
  )
  return [msh, pid, orc, ...obrs].join('\r')
}

// ─── MLLP Framing ────────────────────────────────────────────────────────────

export function wrapMLLP(message: string): Buffer {
  const msgBuf = Buffer.from(message, 'ascii')
  return Buffer.concat([
    Buffer.from([VT]),
    msgBuf,
    Buffer.from([FS, CR_BYTE]),
  ])
}

export function unwrapMLLP(data: Buffer): string | null {
  const start = data.indexOf(VT)
  const end = data.indexOf(FS)
  if (start < 0 || end < 0 || end <= start) return null
  return data.subarray(start + 1, end).toString('ascii')
}

// ─── HL7 Protocol Handler (MLLP state machine) ──────────────────────────────

export class HL7Protocol extends EventEmitter {
  private buffer = Buffer.alloc(0)
  private inMessage = false

  constructor(private sendRaw: (data: Buffer) => void) {
    super()
  }

  /**
   * Feed raw bytes from the transport into the MLLP handler.
   */
  handleData(data: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, data])
    this.processBuffer()
  }

  private processBuffer(): void {
    while (true) {
      const vtIdx = this.buffer.indexOf(VT)
      const fsIdx = this.buffer.indexOf(FS)

      if (vtIdx < 0 || fsIdx < 0 || fsIdx <= vtIdx) break

      // Extract message between VT and FS
      const msgData = this.buffer.subarray(vtIdx + 1, fsIdx).toString('ascii')
      // Advance buffer past FS + CR
      const endIdx = fsIdx + 1
      this.buffer = this.buffer.subarray(
        endIdx < this.buffer.length && this.buffer[endIdx] === CR_BYTE
          ? endIdx + 1
          : endIdx
      )

      try {
        const msg = parseHL7Message(msgData)
        this.emit('frame', 'in', Buffer.from(msgData, 'ascii'))
        this.emit('message', msg)

        // Auto-ACK if it's a result message
        const type = msg.header.messageType
        if (type.startsWith('OUL') || type.startsWith('ORU') || type.startsWith('ADT')) {
          const ack = buildACK(msg)
          this.sendMessage(ack)
        }
      } catch (err) {
        this.emit('error', err instanceof Error ? err : new Error(String(err)))
      }
    }
  }

  /**
   * Send an HL7 message (will be wrapped in MLLP framing).
   */
  sendMessage(message: string): void {
    const frame = wrapMLLP(message)
    this.sendRaw(frame)
    this.emit('frame', 'out', Buffer.from(message, 'ascii'))
  }

  /**
   * Send an order message.
   */
  sendOrder(
    sendingApp: string,
    facility: string,
    patientId: string,
    patientName: string,
    sampleId: string,
    testCodes: string[]
  ): void {
    const msg = buildORMOrder(sendingApp, facility, patientId, patientName, sampleId, testCodes)
    this.sendMessage(msg)
  }
}
