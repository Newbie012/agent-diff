import type { TreeRow } from '@/lib/review-tree'
import { countLeft, getFirstOpen, isHandled, makePile } from '@/lib/threads-first'
import type { ReviewThread } from '@/lib/view-types'

import { getCursorFor } from './review-state'
import type { ReviewState } from './review-state'

interface Known {
  threads: ReviewThread[]
  rows: TreeRow[]
}

/** The cursor on a thread, and the file tree on its file, as it is on the file the diff shows. */
const onThread = (state: ReviewState, id: string | null, { threads, rows }: Known): ReviewState => {
  const thread = threads.find((one) => one.id === id)

  if (thread === undefined || thread.file === '') {
    return { ...state, threadAt: id }
  }

  return {
    ...state,
    threadAt: id,
    selected: thread.file,
    cursor: state.isLayered ? state.cursor : getCursorFor(rows, thread.file),
    row: 0,
    anchor: null,
  }
}

/**
 * `T` turns the page. Into the threads view, the pile is the one kept from last time while any of
 * it still needs you, else every thread that needs you now; the cursor stays on its thread while
 * that still needs you, else goes to the first that does. Back out, the diff shows as it was left.
 */
const turnPage = (state: ReviewState, known: Known): ReviewState => {
  if (state.lead === 'threads') {
    return { ...state, lead: 'diff', isBackToThreads: false }
  }

  const isKept = state.pile !== null && countLeft(state.pile, known.threads) > 0
  const pile = isKept && state.pile !== null ? state.pile : makePile(known.threads)
  const here = known.threads.find((thread) => thread.id === state.threadAt)
  const isHere = isKept && !isHandled(here)
  const at = isHere ? state.threadAt : getFirstOpen(pile, known.threads)

  return onThread(
    { ...state, lead: 'threads', pile, isPanelOpen: true, isBackToThreads: false },
    at,
    known,
  )
}

export { onThread, turnPage }
