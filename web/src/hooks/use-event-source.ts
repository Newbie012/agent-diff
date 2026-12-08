import { useEffect, useRef } from 'react'

/** The handler run when the stream comes back, as events may have been missed while it was down. */
const AGAIN = 'reconnected'
/** Hidden this long, the stream is let go: a browser keeps six connections to a host over HTTP/1.1, and an idle tab must not hold one. */
const LET_GO_MS = 10_000

/**
 * Listens to a server's event stream by name, handing each handler the event's data. A tab hidden
 * for ten seconds closes its stream, so tabs left open in the background do not take up the
 * browser's few connections to the page; a phone that sleeps drops it anyway, and Safari may close
 * it for good. The stream opens when the page is shown, and every opening after the first runs the
 * `reconnected` handler, since what changed meanwhile was never sent.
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
    const state = {
      events: null as EventSource | null,
      opens: 0,
      letGo: undefined as ReturnType<typeof setTimeout> | undefined,
    }

    const close = () => {
      state.events?.close()
      state.events = null
    }

    const connect = () => {
      close()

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
      clearTimeout(state.letGo)

      if (document.visibilityState === 'hidden') {
        state.letGo = setTimeout(close, LET_GO_MS)

        return
      }

      const isRestored = event instanceof PageTransitionEvent && event.persisted

      if (isRestored || state.events === null || state.events.readyState === EventSource.CLOSED) {
        connect()
      }
    }

    if (document.visibilityState === 'hidden') {
      state.letGo = setTimeout(close, LET_GO_MS)
    }

    connect()
    document.addEventListener('visibilitychange', wake)
    globalThis.addEventListener('pageshow', wake)

    return () => {
      clearTimeout(state.letGo)
      document.removeEventListener('visibilitychange', wake)
      globalThis.removeEventListener('pageshow', wake)
      close()
    }
  }, [url])
}
