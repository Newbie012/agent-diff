import { createFileRoute } from '@tanstack/react-router'

import type { Address } from '@/lib/adiff.server'
import { getListener } from '@/lib/listener.server'
import { watchReview } from '@/lib/review-folder.server'
import { getReviewStamp, PARTS } from '@/lib/review-parts.server'
import { findReviewBlock } from '@/lib/review-target.server'
import { getBranchHead } from '@/lib/review.server'
import { getRealWorktree, watchWorktree } from '@/lib/worktree.server'

const NOT_FOUND = 404
const HEAD_MS = 2000
const STAMP_MS = 4000
const BEAT_MS = 25_000

const encoder = new TextEncoder()

const watchHead = (address: Address, tell: () => void) => {
  let head = getBranchHead(address)

  const timer = setInterval(() => {
    const now = getBranchHead(address)

    if (now !== head) {
      head = now
      tell()
    }
  }, HEAD_MS)

  return () => {
    clearInterval(timer)
  }
}

const pollStamp = (address: Address, tell: () => void) => {
  let stamp = ''

  const check = async () => {
    const now = await getReviewStamp(address)

    if (stamp !== '' && now !== stamp) {
      tell()
    }

    stamp = now
  }

  const timer = setInterval(() => {
    void check()
  }, STAMP_MS)

  return () => {
    clearInterval(timer)
  }
}

const NOTHING_TO_STOP = () => undefined

/**
 * Tells the page to read the diff again: when the branch head moves, and when the worktree's
 * uncommitted files change, so an agent's edit shows before it commits.
 */
const watchMoves = (address: Address, moved: () => void) => {
  const worktree = getRealWorktree(address)

  const stops = [
    watchHead(address, moved),
    (worktree === null ? null : watchWorktree(worktree, moved)) ?? NOTHING_TO_STOP,
  ]

  return () => {
    stops.forEach((stop) => {
      stop()
    })
  }
}

/** While the listener's status turns with time (a look expires, a run ends), it is read this often. */
const LISTENER_MS = 2000

type Say = (text: string) => void

/**
 * Sends who answers the review whenever it changes: on adiff's word that an agent looked or took a
 * comment, and on a timer only while the status turns with time. Once stopped, a read still on its
 * way neither sends nor sets the timer again.
 */
const watchListener = (address: Address, say: Say) => {
  const kept = {
    told: '',
    isStopped: false,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  }

  const isStopped = () => kept.isStopped

  const tell = (text: string) => {
    if (text !== kept.told) {
      kept.told = text
      say(`event: listener\ndata: ${text}\n\n`)
    }
  }

  const check = async () => {
    clearTimeout(kept.timer)

    const now = isStopped() ? null : await getListener(address).catch(() => null)

    if (now === null || isStopped()) {
      return
    }

    tell(JSON.stringify(now))

    if (now.isListening || now.run?.state === 'running') {
      kept.timer = setTimeout(() => void check(), LISTENER_MS)
    }
  }

  void check()

  return {
    check: () => void check(),
    stop: () => {
      kept.isStopped = true
      clearTimeout(kept.timer)
    },
  }
}

/** Passes adiff's word on: what changed for the page to read again, and the listener aside. */
const onChanged = (say: Say, listener: ReturnType<typeof watchListener>) => (what: string[]) => {
  const parts = what.filter((kind) => kind !== 'watch')

  if (what.includes('watch') || what.includes('state')) {
    listener.check()
  }

  if (parts.length > 0) {
    say(`event: changed\ndata: ${JSON.stringify({ what: parts })}\n\n`)
  }
}

/**
 * Starts everything a review's stream listens to and returns how to stop each. A watch adiff loses
 * falls back to polling, handed to `keepLater`, which keeps it only while the stream is still open.
 */
const watchAll = (address: Address, say: Say, keepLater: (start: () => () => void) => void) => {
  const listener = watchListener(address, say)
  const changed = onChanged(say, listener)

  const everything = () => {
    changed([...PARTS, 'other'])
  }

  const beat = setInterval(() => {
    say(': still here\n\n')
  }, BEAT_MS)

  return [
    watchMoves(address, () => {
      say('event: moved\ndata: {}\n\n')
    }),
    listener.stop,
    () => {
      clearInterval(beat)
    },
    watchReview(address, {
      onChange: changed,
      onLost: () => {
        keepLater(() => pollStamp(address, everything))
      },
    }) ?? pollStamp(address, everything),
  ]
}

/**
 * The stream ends once, whichever comes first: the browser cancels it (it closed the page, reloaded
 * or let the stream go) or the request aborts. Ending stops every timer and watcher and releases
 * adiff's watch, and nothing is written to the stream after it.
 */
const streamFor = (address: Address, signal: AbortSignal) => {
  const stops: (() => void)[] = []
  const kept = { isOpen: true }

  const end = () => {
    if (!kept.isOpen) {
      return
    }

    kept.isOpen = false

    stops.forEach((stop) => {
      stop()
    })
  }

  const sayOn = (controller: ReadableStreamDefaultController<Uint8Array>) => (text: string) => {
    if (!kept.isOpen) {
      return
    }

    try {
      controller.enqueue(encoder.encode(text))
    } catch {
      end()
    }
  }

  return new ReadableStream<Uint8Array>({
    start: (controller) => {
      const say = sayOn(controller)

      const onAbort = () => {
        if (kept.isOpen) {
          end()
          controller.close()
        }
      }

      const keepLater = (begin: () => () => void) => {
        if (kept.isOpen) {
          stops.push(begin())
        }
      }

      stops.push(...watchAll(address, say, keepLater), () => {
        signal.removeEventListener('abort', onAbort)
      })

      signal.addEventListener('abort', onAbort)

      if (signal.aborted) {
        onAbort()

        return
      }

      say(': watching\n\n')
    },
    cancel: end,
  })
}

export const Route = createFileRoute('/decks/$deck/review-events')({
  server: {
    handlers: {
      GET: ({ params, request }) => {
        const query = new URL(request.url).searchParams

        try {
          const address = findReviewBlock({
            deck: params.deck,
            point: query.get('point') ?? '',
            branch: query.get('branch') ?? '',
          })

          return new Response(streamFor(address, request.signal), {
            headers: {
              'content-type': 'text/event-stream',
              'cache-control': 'no-cache',
              connection: 'keep-alive',
            },
          })
        } catch {
          return new Response(null, { status: NOT_FOUND })
        }
      },
    },
  },
})
