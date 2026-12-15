import { spawn } from 'node:child_process'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'

import { getRefusal } from './adiff-version.server.ts'
import { READ_ONLY_GIT } from './git-env.server.ts'

const RETRY_MS = 30_000

interface Answered {
  exit: number
  answer: unknown
}

interface Served {
  child: ChildProcessWithoutNullStreams
  pending: Map<number, PromiseWithResolvers<Answered>>
  watchers: Map<number, { onChange: (what: string[]) => void; onLost: () => void }>
}

interface ServeState {
  served: Served | null
  downUntil: number
  nextId: number
}

const SHARED = Symbol.for('adiff-web.serve')

/**
 * One adiff serve for the whole server, held on the global object rather than in this module:
 * Vite runs the module again after an edit in dev, and a copy with its own state started another
 * serve each time, leaving the old ones running for as long as the server did.
 */
const shared = globalThis as Record<symbol, ServeState | undefined>

shared[SHARED] ??= { served: null, downUntil: 0, nextId: 0 }

const state: ServeState = shared[SHARED]

const getCommand = () => (process.env['ADIFF_BIN'] ?? 'adiff').split(' ').filter(Boolean)

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const readLine = (line: string): Record<string, unknown> | null => {
  try {
    const parsed: unknown = JSON.parse(line)

    return isObject(parsed) && typeof parsed['id'] === 'number' ? parsed : null
  } catch {
    return null
  }
}

const hear = (current: Served, line: string) => {
  const heard = readLine(line)
  const id = Number(heard?.['id'])

  if (heard === null) {
    return
  }

  if (heard['event'] === 'changed') {
    const what = Array.isArray(heard['what']) ? heard['what'].map(String) : ['other']

    current.watchers.get(id)?.onChange(what)

    return
  }

  current.pending.get(id)?.resolve({ exit: Number(heard['exit'] ?? 1), answer: heard['answer'] })
  current.pending.delete(id)
}

const lose = (current: Served) => {
  if (state.served === current) {
    state.served = null
    state.downUntil = Date.now() + RETRY_MS
  }

  current.pending.forEach((waiting) => {
    waiting.reject(new Error('adiff serve stopped'))
  })

  current.pending.clear()

  const lost = [...current.watchers.values()]

  current.watchers.clear()

  lost.forEach((watcher) => {
    watcher.onLost()
  })
}

const spawnServed = (): Served => {
  const [bin = 'adiff', ...lead] = getCommand()

  const child = spawn(bin, [...lead, 'serve'], {
    env: READ_ONLY_GIT,
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  const current: Served = { child, pending: new Map(), watchers: new Map() }

  createInterface({ input: child.stdout }).on('line', (line) => {
    hear(current, line)
  })

  child.on('exit', () => {
    lose(current)
  })

  child.on('error', () => {
    lose(current)
  })

  child.stdin.on('error', () => {
    lose(current)
  })

  return current
}

const start = (): Served | null => {
  if (state.served === null && Date.now() >= state.downUntil) {
    state.served = spawnServed()
  }

  return state.served
}

const send = (current: Served, request: Record<string, unknown>) => {
  current.child.stdin.write(`${JSON.stringify(request)}\n`)
}

const lastJson = (said: string) =>
  said.split('\n').findLast((candidate) => candidate.startsWith('{')) ?? '{}'

const toAnswered = (said: string, exit: number): Answered => {
  try {
    return { exit, answer: JSON.parse(lastJson(said)) }
  } catch {
    return { exit: 1, answer: { ok: false, error: { type: 'AdiffFailed', suggestion: said } } }
  }
}

const collect = (stream: NodeJS.ReadableStream) => {
  const chunks: string[] = []

  stream.setEncoding('utf8')

  stream.on('data', (chunk: string) => {
    chunks.push(chunk)
  })

  return chunks
}

const spawned = async (args: string[], piped: string): Promise<Answered> => {
  const [bin = 'adiff', ...lead] = getCommand()

  const child = spawn(bin, [...lead, ...args], {
    env: READ_ONLY_GIT,
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  child.stdin.on('error', () => undefined)
  child.stdin.end(piped)

  const stdout = collect(child.stdout)
  const stderr = collect(child.stderr)
  const closed: unknown[] = await once(child, 'close')
  const exit = Number(closed[0] ?? 1)

  return toAnswered((exit === 0 ? stdout : stderr).join(''), exit)
}

const isNotServed = (answered: Answered) =>
  isObject(answered.answer) &&
  isObject(answered.answer['error']) &&
  ['UnknownCommand', 'NotServed'].includes(String(answered.answer['error']['type']))

const takeId = () => {
  state.nextId += 1

  return state.nextId
}

const askServed = (current: Served, args: string[], piped: string) => {
  const id = takeId()
  const waiting = Promise.withResolvers<Answered>()

  current.pending.set(id, waiting)
  send(current, { id, args, piped })

  return waiting.promise
}

const ask = async (args: string[], piped = ''): Promise<Answered> => {
  const refusal = getRefusal(getCommand())

  if (refusal !== null) {
    return { exit: 1, answer: { ok: false, error: { type: 'AdiffTooOld', suggestion: refusal } } }
  }

  const current = start()

  if (current === null) {
    return spawned(args, piped)
  }

  try {
    const answered = await askServed(current, args, piped)

    return isNotServed(answered) ? await spawned(args, piped) : answered
  } catch {
    return spawned(args, piped)
  }
}

const watch = (
  address: string[],
  handlers: { onChange: (what: string[]) => void; onLost: () => void },
) => {
  const current = getRefusal(getCommand()) === null ? start() : null

  if (current === null) {
    return null
  }

  const id = takeId()

  current.watchers.set(id, handlers)
  send(current, { id, watch: address })

  return () => {
    current.watchers.delete(id)

    if (state.served === current) {
      send(current, { id, unwatch: true })
    }
  }
}

const prewarm = () => {
  if (getRefusal(getCommand()) === null) {
    start()
  }
}

export { ask, prewarm, watch }
export type { Answered }
