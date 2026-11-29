import type { Pile } from '@/lib/threads-first'

/** What the review state keeps for the threads view (`T`). */
interface ThreadsFields {
  /** What fills the middle: the diff, or every thread that needs you, one scroll. */
  lead: 'diff' | 'threads'
  /** The threads view's threads, in the order and sections they had when the page turned. */
  pile: Pile | null
  /** The thread the threads view's cursor is on. */
  threadAt: string | null
  /** The diff was opened from the threads view, so `esc` goes back to it. */
  isBackToThreads: boolean
}

const THREADS_START: ThreadsFields = {
  lead: 'diff',
  pile: null,
  threadAt: null,
  isBackToThreads: false,
}

export { THREADS_START }
export type { ThreadsFields }
