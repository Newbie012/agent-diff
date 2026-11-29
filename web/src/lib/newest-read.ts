interface Reads {
  started: number
  shown: number
}

const createReads = (): Reads => ({ started: 0, shown: 0 })

const readNewest = async <Value>(reads: Reads, load: () => Promise<Value>) => {
  reads.started += 1

  const order = reads.started
  const next = await load()

  if (order < reads.shown) {
    return null
  }

  reads.shown = order

  return next
}

export { createReads, readNewest }
export type { Reads }
