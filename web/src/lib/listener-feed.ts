type Hear = (data: string) => void

const feeds = new Map<string, Set<Hear>>()

/** Hands the listener's status, as the review's event stream sent it, to whoever shows it. */
const tellListener = (key: string, data: string) => {
  feeds.get(key)?.forEach((hear) => {
    hear(data)
  })
}

const hearListener = (key: string, hear: Hear) => {
  const heard = feeds.get(key) ?? new Set<Hear>()

  heard.add(hear)
  feeds.set(key, heard)

  return () => {
    heard.delete(hear)
  }
}

export { hearListener, tellListener }
