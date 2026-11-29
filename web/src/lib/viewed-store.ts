import * as v from 'valibot'

const VIEWED_KEY = 'review-deck-viewed-at'
const SINCE_KEY = '_since'
const SERVER_VIEWED: Record<string, string> = {}

const listeners = new Set<() => void>()
let cache: Record<string, string> | null = null

const readStored = () => {
  try {
    const parsed = v.safeParse(
      v.record(v.string(), v.string()),
      JSON.parse(localStorage.getItem(VIEWED_KEY) ?? 'null'),
    )

    return parsed.success ? parsed.output : null
  } catch {
    return null
  }
}

const read = () => {
  cache ??= readStored() ?? { [SINCE_KEY]: new Date().toISOString() }

  return cache
}

const store = (next: Record<string, string>) => {
  try {
    localStorage.setItem(VIEWED_KEY, JSON.stringify(next))

    return true
  } catch {
    return false
  }
}

const markViewed = (key: string, latest: string) => {
  const now = new Date().toISOString()

  cache = { ...read(), [key]: latest > now ? latest : now }
  store(cache)

  listeners.forEach((listener) => {
    listener()
  })
}

const getViewedAt = (viewed: Record<string, string>, key: string) =>
  viewed[key] ?? viewed[SINCE_KEY] ?? ''

const subscribeViewed = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

const getViewedSnapshot = (): Record<string, string> => read()

const getServerViewed = () => SERVER_VIEWED

export { getServerViewed, getViewedAt, getViewedSnapshot, markViewed, subscribeViewed }
