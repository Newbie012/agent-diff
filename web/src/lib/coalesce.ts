interface Runs<Value> {
  running: Promise<Value> | null
  next: Promise<Value> | null
}

/**
 * Runs `run` one at a time. A call made while it runs waits for that run, then shares one more,
 * so it sees everything that happened before the call, and any number of calls meanwhile cost
 * that one run. A review's live stream sends a change every second or two while an agent works,
 * and a read can take longer than that: without this the reads pile up and every other request
 * of the page, the file the reader opens among them, waits behind them.
 */
const createCoalesced = <Value>(run: () => Promise<Value>) => {
  const runs: Runs<Value> = { running: null, next: null }

  const start = async () => {
    const started = run()

    runs.running = started

    try {
      return await started
    } finally {
      if (runs.running === started) {
        runs.running = null
      }
    }
  }

  const after = async (running: Promise<Value>) => {
    try {
      await running
    } catch {
      // The run after it is asked for all the same.
    }

    runs.next = null

    return start()
  }

  const call = (): Promise<Value> => {
    if (runs.running === null) {
      return start()
    }

    runs.next ??= after(runs.running)

    return runs.next
  }

  /** The run under way, else a new one: for a caller that takes whatever is being read now. */
  const current = (): Promise<Value> => runs.running ?? start()

  return Object.assign(call, { current })
}

export { createCoalesced }
