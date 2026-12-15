import { useEffect, useRef } from 'react'

import { useEventSource } from '@/hooks/use-event-source'
import { loadReviewCommits } from '@/lib/review-read.functions'
import type { ReviewOutline } from '@/lib/view-types'

/** While the page is shown, it asks git for the review's commits this often. */
const CHECK_MS = 30_000

/** A commit git gives that is not the one the outline was read at. An unknown one never moved. */
const isOther = (now: string, read: string) => now !== '' && read !== '' && !now.startsWith(read)

const isMovedPast = (now: { head: string; base: string }, outline: ReviewOutline) =>
  isOther(now.head, outline.head.sha) || isOther(now.base, outline.base.sha)

const isShown = () => document.visibilityState !== 'hidden'

/**
 * Checks the review's branch head and merge base against the ones the outline on screen was read
 * at: when the page is shown again, and every 30 seconds while it is shown. Either one moved, the
 * stream missed it (it was down, or a read caught the branch half rewritten), so the page reads
 * the whole review again, as on the stream's `moved`.
 */
const useCommitCheck = (
  { place, branch }: { place: string; branch: string },
  outline: ReviewOutline | null,
  onMoved: () => void,
) => {
  const latest = useRef({ outline, onMoved })

  useEffect(() => {
    latest.current = { outline, onMoved }
  })

  useEffect(() => {
    const kept = { isBusy: false, isStopped: false }

    const check = async () => {
      const read = latest.current.outline

      if (kept.isBusy || !isShown() || read?.error !== null) {
        return
      }

      kept.isBusy = true

      try {
        const now = await loadReviewCommits({
          data: { place, branch, base: read.base.label ?? '' },
        })

        // A newer outline came while git was asked: the next check compares against it.
        if (!kept.isStopped && latest.current.outline === read && isMovedPast(now, read)) {
          latest.current.onMoved()
        }
      } catch {
        // The next check asks again.
      } finally {
        kept.isBusy = false
      }
    }

    const onShown = () => {
      if (isShown()) {
        void check()
      }
    }

    const timer = setInterval(() => void check(), CHECK_MS)

    document.addEventListener('visibilitychange', onShown)

    return () => {
      kept.isStopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onShown)
    }
  }, [place, branch])
}

/**
 * What keeps the outline on screen current: the review's event stream, each word handed to
 * `words`, and the page's own check of the commits, which runs `words.moved` when the stream
 * missed a move.
 */
export const useReviewStream = (
  target: { place: string; branch: string },
  outline: ReviewOutline | null,
  words: Readonly<Record<string, (data: string) => void>> & { moved: () => void },
) => {
  useEventSource(`/review/events?${new URLSearchParams(target)}`, {
    ...words,
    theme: () => {
      globalThis.dispatchEvent(new Event('adiff-theme'))
    },
  })

  useCommitCheck(target, outline, words.moved)
}
