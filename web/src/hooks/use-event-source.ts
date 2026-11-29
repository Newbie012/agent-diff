import { useEffect, useRef } from 'react'

/** The handler run when the stream comes back, as events may have been missed while it was down. */
const AGAIN = 'reconnected'
/** Away this long, the stream is opened anew on return: a phone has likely dropped it. */
const AWAY_MS = 15_000

/**
 * Listens to a server's event stream by name, handing each handler the event's data. A phone that sleeps drops the stream, and Safari may
 * close it for good, so it opens anew whenever the page is shown again; every opening after the
 * first runs the `reconnected` handler, since what changed meanwhile was never sent.
 */
export const useEventSource = (
  url: string,
  handlers: Readonly<Record<string, (data: string) => void>>,
) => {
  const latest = useRef(handlers)

  useEffect(() => {
    latest.current = handlers
  })

  useEffect(() => {
    const state = { events: null as EventSource | null, opens: 0, hiddenAt: 0 }

    const connect = () => {
      state.events?.close()

      const events = new EventSource(url)

      for (const name of Object.keys(latest.current).filter((one) => one !== AGAIN)) {
        events.addEventListener(name, (event) => {
          latest.current[name]?.(event instanceof MessageEvent ? String(event.data) : '')
        })
      }

      events.addEventListener('open', () => {
        state.opens += 1

        if (state.opens > 1) {
          latest.current[AGAIN]?.('')
        }
      })

      state.events = events
    }

    const wake = (event: Event) => {
      if (document.visibilityState === 'hidden') {
        state.hiddenAt = Date.now()

        return
      }

      const isRestored = event instanceof PageTransitionEvent && event.persisted
      const isAway = state.hiddenAt > 0 && Date.now() - state.hiddenAt > AWAY_MS

      if (isRestored || isAway || state.events?.readyState === EventSource.CLOSED) {
        connect()
      }

      state.hiddenAt = 0
    }

    connect()
    document.addEventListener('visibilitychange', wake)
    globalThis.addEventListener('pageshow', wake)

    return () => {
      document.removeEventListener('visibilitychange', wake)
      globalThis.removeEventListener('pageshow', wake)
      state.events?.close()
    }
  }, [url])
}
