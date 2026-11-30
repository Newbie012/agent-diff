import { spawn } from 'node:child_process'
import { once } from 'node:events'

import * as v from 'valibot'

import { getPullKey, pullStateSchema } from './pull-link.ts'
import type { PullRef, PullState } from './pull-link.ts'

const CACHE_MS = 60_000
const GH_TIMEOUT_MS = 15_000
const MAX_RUNNING = 4
const FIELDS = 'state,isDraft,reviewDecision,title,number'

interface Cached {
  at: number
  pull: PullState | null
}

const cache = new Map<string, Cached>()
const inFlight = new Map<string, Promise<PullState | null>>()
const queue: (() => void)[] = []
const slots = { running: 0 }

const getGh = () => process.env['GH_BIN'] ?? 'gh'

const runGh = async (args: string[]) => {
  const child = spawn(getGh(), args, {
    shell: false,
    stdio: ['ignore', 'pipe', 'ignore'],
    signal: AbortSignal.timeout(GH_TIMEOUT_MS),
  })

  const chunks: Buffer[] = []

  child.stdout.on('data', (chunk: Buffer) => {
    chunks.push(chunk)
  })

  try {
    const closed: unknown[] = await once(child, 'close')

    return closed[0] === 0 ? Buffer.concat(chunks).toString('utf8') : null
  } catch {
    return null
  }
}

const takeSlot = () => {
  if (slots.running < MAX_RUNNING) {
    slots.running += 1

    return Promise.resolve(undefined)
  }

  const waiting = Promise.withResolvers<undefined>()

  queue.push(() => {
    waiting.resolve(undefined)
  })

  return waiting.promise
}

const giveSlot = () => {
  const next = queue.shift()

  if (next === undefined) {
    slots.running -= 1

    return
  }

  next()
}

const readPull = (stdout: string | null): PullState | null => {
  try {
    const parsed = v.safeParse(pullStateSchema, JSON.parse(stdout ?? 'null'))

    return parsed.success ? parsed.output : null
  } catch {
    return null
  }
}

const fetchPull = async ({ owner, repo, number }: PullRef) => {
  await takeSlot()

  try {
    const stdout = await runGh([
      'pr',
      'view',
      number,
      '--repo',
      `${owner}/${repo}`,
      '--json',
      FIELDS,
    ])

    return readPull(stdout)
  } finally {
    giveSlot()
  }
}

const getPull = (ref: PullRef) => {
  const key = getPullKey(ref)
  const cached = cache.get(key)

  if (cached !== undefined && Date.now() - cached.at < CACHE_MS) {
    return Promise.resolve(cached.pull)
  }

  const running = inFlight.get(key)

  if (running !== undefined) {
    return running
  }

  const request = (async () => {
    const pull = await fetchPull(ref)

    cache.set(key, { at: Date.now(), pull })
    inFlight.delete(key)

    return pull
  })()

  inFlight.set(key, request)

  return request
}

export const getPullStates = async (refs: PullRef[]) => {
  const keys = [...new Map(refs.map((ref) => [getPullKey(ref), ref])).entries()]
  const pulls = await Promise.all(keys.map(([, ref]) => getPull(ref)))

  return Object.fromEntries(keys.map(([key], index) => [key, pulls[index] ?? null]))
}
