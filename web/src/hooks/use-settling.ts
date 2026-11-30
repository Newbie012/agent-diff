import { useCallback, useRef } from 'react'

/** With no word from the stream this long after a write, the page reads the answers itself. */
const UNHEARD_MS = 1500

/**
 * Writes wait for the read the stream's word about them brings, so one change costs one read:
 * the write's own refresh and the stream's event used to read the review twice. adiff tells the
 * stream as soon as the write lands, often before the write's own answer reaches the page, so a
 * write that finds that read already under way waits for it rather than asking for another.
 */
export const useSettling = (fallback: () => Promise<unknown>) => {
  const waiting = useRef<(() => void)[]>([])
  const running = useRef<Promise<void> | null>(null)

  const settle = useCallback(async (work: Promise<unknown>) => {
    const owed = waiting.current

    waiting.current = []

    const done = (async () => {
      await work
    })()

    running.current = done
    await done

    if (running.current === done) {
      running.current = null
    }

    owed.forEach((resolve) => {
      resolve()
    })
  }, [])

  const awaitNext = useCallback(() => {
    if (running.current !== null) {
      return running.current
    }

    const { promise, resolve } = Promise.withResolvers<undefined>()

    waiting.current.push(() => {
      resolve(undefined)
    })

    const mine = waiting.current.at(-1)

    setTimeout(() => {
      if (mine !== undefined && waiting.current.includes(mine)) {
        void settle(fallback())
      }
    }, UNHEARD_MS)

    return promise
  }, [settle, fallback])

  return { settle, awaitNext }
}
