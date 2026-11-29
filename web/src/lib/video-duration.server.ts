import { closeSync, openSync, readSync } from 'node:fs'
import path from 'node:path'

const HEAD_BYTES = 8192
const DURATION_ID = Buffer.from('4489', 'hex')
const SCALE_ID = Buffer.from('2AD7B1', 'hex')
const DEFAULT_SCALE = 1_000_000
const NANOSECONDS = 1_000_000_000
const FLOAT32 = 0x84
const FLOAT64 = 0x88
const FLOAT64_BYTES = 8
const SIZE_MARK = 0x80
const MAX_SCALE_BYTES = 8
const BYTE = 256
const MAX_SECONDS = 86_400

const readHead = (file: string) => {
  const buffer = Buffer.alloc(HEAD_BYTES)
  const handle = openSync(file, 'r')

  try {
    return buffer.subarray(0, readSync(handle, buffer, 0, HEAD_BYTES, 0))
  } finally {
    closeSync(handle)
  }
}

const findId = (head: Buffer, id: Buffer) => head.indexOf(id)

const readScale = (head: Buffer) => {
  const at = findId(head, SCALE_ID)
  const sizeByte = at === -1 ? undefined : head[at + SCALE_ID.length]

  if (sizeByte === undefined || sizeByte < SIZE_MARK) {
    return DEFAULT_SCALE
  }

  const length = sizeByte - SIZE_MARK
  const start = at + SCALE_ID.length + 1

  if (length < 1 || length > MAX_SCALE_BYTES || start + length > head.length) {
    return DEFAULT_SCALE
  }

  return [...head.subarray(start, start + length)].reduce((total, byte) => total * BYTE + byte, 0)
}

const readTicks = (head: Buffer) => {
  const at = findId(head, DURATION_ID)
  const start = at + DURATION_ID.length + 1

  if (at === -1 || start + FLOAT64_BYTES > head.length) {
    return null
  }

  const sizeByte = head[at + DURATION_ID.length]

  if (sizeByte === FLOAT32) {
    return head.readFloatBE(start)
  }

  return sizeByte === FLOAT64 ? head.readDoubleBE(start) : null
}

const getWebmSeconds = (file: string) => {
  const head = readHead(file)
  const ticks = readTicks(head)

  if (ticks === null) {
    return null
  }

  const seconds = (ticks * readScale(head)) / NANOSECONDS

  return Number.isFinite(seconds) && seconds > 0 && seconds < MAX_SECONDS ? seconds : null
}

const getVideoSeconds = (file: string) => {
  if (path.extname(file).toLowerCase() !== '.webm') {
    return null
  }

  try {
    return getWebmSeconds(file)
  } catch {
    return null
  }
}

export { getVideoSeconds }
