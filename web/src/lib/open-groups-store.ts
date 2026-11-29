import * as v from 'valibot'

import type { QueueState } from './deck-status'

const OPEN_KEY = 'review-deck-open-groups'

const DEFAULT_OPEN: Record<QueueState, boolean> = {
  now: true,
  yours: true,
  mine: true,
  done: false,
}

const listeners = new Set<() => void>()
let cache: Record<string, boolean> | null = null

const readStored = () => {
  try {
    const parsed = v.safeParse(
      v.record(v.string(), v.boolean()),
      JSON.parse(localStorage.getItem(OPEN_KEY) ?? 'null'),
    )

    return parsed.success ? parsed.output : null
  } catch {
    return null
  }
}

const read = () => {
  cache ??= { ...DEFAULT_OPEN, ...readStored() }

  return cache
}

const setGroupOpen = (state: QueueState, isOpen: boolean) => {
  cache = { ...read(), [state]: isOpen }

  try {
    localStorage.setItem(OPEN_KEY, JSON.stringify(cache))
  } catch {
    cache = { ...cache }
  }

  listeners.forEach((listener) => {
    listener()
  })
}

const subscribeOpenGroups = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

const getOpenGroups = (): Record<string, boolean> => read()

const getServerOpenGroups = (): Record<string, boolean> => DEFAULT_OPEN

export { getOpenGroups, getServerOpenGroups, setGroupOpen, subscribeOpenGroups }
