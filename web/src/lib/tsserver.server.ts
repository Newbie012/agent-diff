import { spawn } from 'node:child_process'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import * as v from 'valibot'

const IDLE_MS = 600_000
const ANSWER_MS = 60_000
const HEAP_MB = 4096
const HEADER_END = '\r\n\r\n'
const LENGTH = /Content-Length: (?<length>\d+)/u

interface Position {
  file: string
  line: number
  offset: number
}

interface TsServer {
  worktree: string
  child: ChildProcessWithoutNullStreams
  pending: Map<number, PromiseWithResolvers<unknown>>
  opened: Map<string, number>
  buffer: Buffer
  seq: number
  idle: NodeJS.Timeout | undefined
}

const responseSchema = v.object({
  type: v.literal('response'),
  request_seq: v.number(),
  success: v.boolean(),
  body: v.optional(v.unknown()),
})

const servers = new Map<string, TsServer>()

const resolveFrom = (from: string) => {
  try {
    return createRequire(from).resolve('typescript/lib/tsserver.js')
  } catch {
    return null
  }
}

const findTsServer = (worktree: string) => {
  const own = path.join(worktree, 'node_modules', 'typescript', 'lib', 'tsserver.js')

  return existsSync(own)
    ? own
    : (resolveFrom(import.meta.url) ?? resolveFrom(path.join(process.cwd(), 'package.json')))
}

const stop = (server: TsServer) => {
  clearTimeout(server.idle)

  if (servers.get(server.worktree) === server) {
    servers.delete(server.worktree)
  }

  server.pending.forEach((waiting) => {
    waiting.reject(new Error('tsserver stopped'))
  })

  server.pending.clear()
  server.child.kill()
}

const hear = (server: TsServer, text: string) => {
  try {
    const parsed = v.safeParse(responseSchema, JSON.parse(text))

    if (!parsed.success) {
      return
    }

    const waiting = server.pending.get(parsed.output.request_seq)

    server.pending.delete(parsed.output.request_seq)
    waiting?.resolve(parsed.output.success ? parsed.output.body : null)
  } catch {
    stop(server)
  }
}

const takeFrame = (server: TsServer) => {
  const end = server.buffer.indexOf(HEADER_END)
  const header = end === -1 ? '' : server.buffer.subarray(0, end).toString('utf8')
  const length = Number(LENGTH.exec(header)?.groups?.['length'] ?? Number.NaN)
  const start = end + HEADER_END.length

  if (end === -1 || Number.isNaN(length) || server.buffer.length < start + length) {
    return null
  }

  const body = server.buffer.subarray(start, start + length).toString('utf8')

  server.buffer = server.buffer.subarray(start + length)

  return body
}

const readFrames = (server: TsServer) => {
  const body = takeFrame(server)

  if (body !== null) {
    hear(server, body)
    readFrames(server)
  }
}

const getEnv = () =>
  Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('TSS_')))

const startChild = (worktree: string, script: string) =>
  spawn(
    process.execPath,
    [
      `--max-old-space-size=${String(HEAP_MB)}`,
      script,
      '--disableAutomaticTypingAcquisition',
      '--suppressDiagnosticEvents',
      '--noGetErrOnBackgroundUpdate',
      '--locale',
      'en',
    ],
    { cwd: worktree, env: getEnv(), stdio: ['pipe', 'pipe', 'pipe'] },
  )

const listen = (server: TsServer) => {
  const lose = () => {
    stop(server)
  }

  server.child.stdout.on('data', (chunk: Buffer) => {
    server.buffer = Buffer.concat([server.buffer, chunk])
    readFrames(server)
  })

  server.child.stderr.resume()
  server.child.on('exit', lose)
  server.child.on('error', lose)
  server.child.stdin.on('error', lose)
}

const spawnTsServer = (worktree: string): TsServer | null => {
  const script = findTsServer(worktree)

  if (script === null) {
    return null
  }

  const server: TsServer = {
    worktree,
    child: startChild(worktree, script),
    pending: new Map(),
    opened: new Map(),
    buffer: Buffer.alloc(0),
    seq: 0,
    idle: undefined,
  }

  listen(server)

  return server
}

const touch = (server: TsServer) => {
  clearTimeout(server.idle)

  server.idle = setTimeout(() => {
    stop(server)
  }, IDLE_MS)

  server.idle.unref()
}

const getServer = (worktree: string) => {
  const running = servers.get(worktree)

  if (running !== undefined) {
    return running
  }

  const started = spawnTsServer(worktree)

  if (started !== null) {
    servers.set(worktree, started)
  }

  return started
}

const send = (server: TsServer, command: string, args: Record<string, unknown>) => {
  server.seq += 1
  touch(server)

  server.child.stdin.write(
    `${JSON.stringify({ seq: server.seq, type: 'request', command, arguments: args })}\n`,
  )

  return server.seq
}

const request = (server: TsServer, command: string, args: Record<string, unknown>) => {
  const waiting = Promise.withResolvers<unknown>()
  const seq = send(server, command, args)

  const timer = setTimeout(() => {
    server.pending.delete(seq)
    waiting.reject(new Error(`tsserver did not answer ${command}`))
  }, ANSWER_MS)

  server.pending.set(seq, waiting)

  return waiting.promise.finally(() => {
    clearTimeout(timer)
  })
}

const ensureOpen = async (server: TsServer, file: string) => {
  const mtime = statSync(file).mtimeMs
  const known = server.opened.get(file)

  server.opened.set(file, mtime)

  if (known === undefined) {
    send(server, 'open', { file, projectRootPath: server.worktree })

    return
  }

  if (known !== mtime) {
    await request(server, 'reload', { file, tmpfile: file })
  }
}

const ask = async (worktree: string, command: string, at: Position) => {
  const server = getServer(worktree)

  if (server === null) {
    return null
  }

  await ensureOpen(server, at.file)

  return request(server, command, { ...at })
}

const stopTsServers = () => {
  servers.forEach((server) => {
    stop(server)
  })
}

process.once('exit', stopTsServers)

export { ask }
export type { Position }
