import { getPullKey } from './pull-link.ts'
import type { PullRef, PullState } from './pull-link.ts'
import { loadPullStates } from './pull.functions.ts'

const FRESH_MS = 60_000

type PullEntry = { status: 'loading' } | { status: 'done'; at: number; pull: PullState | null }

const LOADING: PullEntry = { status: 'loading' }

const entries = new Map<string, PullEntry>()
const listeners = new Set<() => void>()
const pending = new Map<string, PullRef>()
const flushing = { isScheduled: false }

const notify = () => {
  listeners.forEach((listener) => {
    listener()
  })
}

const settle = (keys: string[], states: Record<string, PullState | null>) => {
  const at = Date.now()

  keys.forEach((key) => {
    entries.set(key, { status: 'done', at, pull: states[key] ?? null })
  })

  notify()
}

const flush = async () => {
  flushing.isScheduled = false

  const batch = [...pending.entries()]

  pending.clear()

  const keys = batch.map(([key]) => key)

  try {
    settle(keys, await loadPullStates({ data: { pulls: batch.map(([, ref]) => ref) } }))
  } catch {
    settle(keys, {})
  }
}

const isFresh = (entry: PullEntry | undefined) =>
  entry !== undefined && (entry.status === 'loading' || Date.now() - entry.at < FRESH_MS)

const requestPull = (ref: PullRef) => {
  const key = getPullKey(ref)

  if (isFresh(entries.get(key))) {
    return
  }

  entries.set(key, entries.get(key) ?? LOADING)
  pending.set(key, ref)

  if (!flushing.isScheduled) {
    flushing.isScheduled = true

    setTimeout(() => {
      void flush()
    }, 0)
  }
}

const subscribePulls = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

const getPullEntry = (key: string) => entries.get(key)

const getServerPullEntry = (): PullEntry | undefined => undefined

export { getPullEntry, getServerPullEntry, requestPull, subscribePulls }

export type { PullEntry }
