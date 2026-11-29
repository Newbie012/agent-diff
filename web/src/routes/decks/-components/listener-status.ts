import type { useReviewListener } from '@/hooks/use-review-listener'
import type { ReviewThread } from '@/lib/view-types'

type ListenerModel = ReturnType<typeof useReviewListener>
type StatusThread = ReviewThread

/**
 * The comments an agent picked up lately and has not answered yet. While it works on one it does
 * not wait on adiff, so it would otherwise read as gone.
 */
const countWorkedOn = ({ listener }: ListenerModel, threads: readonly ReviewThread[]) => {
  const taken = new Set(listener?.takenLately)

  return threads.filter((thread) => taken.has(thread.id) && thread.stand === 'waiting').length
}

const getWorkingText = (count: number) =>
  `An agent is working on ${String(count)} ${count === 1 ? 'comment' : 'comments'}`

const getStatus = ({ listener }: ListenerModel, working: number) => {
  const run = listener?.run

  if (run?.state === 'running') {
    return listener?.isListening === true
      ? `A headless ${run.agent} is listening`
      : `A headless ${run.agent} is working`
  }

  if (listener?.isListening === true) {
    return 'An agent is listening'
  }

  return working > 0 ? getWorkingText(working) : 'No agent is watching this review'
}

/** Comments an agent is working on, and comments no agent has picked up, for the listener bar. */
const countThreads = (model: ListenerModel, threads: readonly ReviewThread[]) => ({
  working: countWorkedOn(model, threads),
  waiting: threads.filter((thread) => thread.stand === 'filed').length,
})

export { countThreads, getStatus }
export type { StatusThread }
