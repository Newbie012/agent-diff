import { useEffect, useRef } from 'react'

/** The handler run when the stream comes back, as events may have been missed while it was down. */
const AGAIN = 'reconnected'
/** Hidden this long, the stream is let go: a browser keeps six connections to a host over HTTP/1.1, and an idle tab must not hold one. */
const LET_GO_MS = 10_000

/**
 * Whether a page shown again needs a new stream: restored from the back-forward cache, away long
 * enough for a phone to have left a dead one, or with none open.
 */
const isStale = (
  event: Event,
  { events, hiddenAt }: { events: EventSource | null; hiddenAt: number },
) => {
  const isRestored = event instanceof PageTransitionEvent && event.persisted
  const isAway = hiddenAt > 0 && Date.now() - hiddenAt >= LET_GO_MS
  const isGone = events === null || events.readyState === EventSource.CLOSED

  return isRestored || isAway || isGone
}

/**
 * Listens to a server's event stream by name, handing each handler the event's data. A tab hidden
 * for ten seconds closes its stream, so tabs left open in the background do not take up the
 * browser's few connections to the page. A phone that sleeps may suspend that timer and leave a dead
 * stream reading as open, so a page shown after ten seconds away always opens the stream anew. Each
 * opening after the first runs the `reconnected` handler, since what changed meanwhile was never
 * sent.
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
      hiddenAt: 0,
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

    const hide = () => {
      state.hiddenAt = Date.now()
      state.letGo = setTimeout(close, LET_GO_MS)
    }

    const wake = (event: Event) => {
      clearTimeout(state.letGo)

      if (document.visibilityState === 'hidden') {
        hide()

        return
      }

      if (isStale(event, state)) {
        connect()
      }

      state.hiddenAt = 0
    }

    if (document.visibilityState === 'hidden') {
      hide()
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
