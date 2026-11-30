/**
 * A map that keeps only the `limit` entries used last: reading or writing an entry makes it the
 * newest, and the oldest goes once the map is full. The server keeps whole reviews this way, so a
 * day of opening branches does not keep every one of them in memory.
 */
const keepRecent = <Value>(limit: number) => {
  const entries = new Map<string, Value>()

  const touch = (key: string, value: Value) => {
    entries.delete(key)
    entries.set(key, value)

    const [oldest] = entries.keys()

    if (entries.size > limit && oldest !== undefined) {
      entries.delete(oldest)
    }

    return value
  }

  const get = (key: string) => {
    const value = entries.get(key)

    return value === undefined ? undefined : touch(key, value)
  }

  const forget = (key: string) => {
    entries.delete(key)
  }

  return { get, set: touch, forget }
}

/** Whole reviews the server holds at once: the ones a reviewer moves between in a sitting. */
const REVIEWS_KEPT = 6

export { keepRecent, REVIEWS_KEPT }
