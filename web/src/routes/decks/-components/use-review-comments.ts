import { useKnownComments } from '@/hooks/use-known-comments'
import type { LiveState } from '@/lib/live-schema'
import { toReviewLive } from '@/lib/review-threads'
import { postReviewComment, replyReviewComment, settleReviewComment } from '@/lib/review.functions'
import { getPicked, toRange, toRefText } from '@/lib/threads'
import type { PickedRows } from '@/lib/threads'
import type { RenderedReview, RenderedRow } from '@/lib/view-types'

import type { FileSelection } from './diff-row'
import type { ThreadActions } from './line-thread'
import { useLineSelection } from './use-line-selection'
import { useOptimisticReview, written } from './use-optimistic-review'

interface ReviewCommentsInput {
  deck: string
  point: string
  live: LiveState
  block: RenderedReview
  refresh: () => Promise<void>
}

/** Where a new comment shows until adiff's answer places it. */
const getShownAt = (picked: PickedRows) => ({
  ...toRange(picked),
  code: '',
  parent: null,
  resolved: false,
})

const useReviewComments = (input: ReviewCommentsInput) => {
  const lines = useLineSelection()
  const optimistic = useOptimisticReview(input.refresh)
  const reviewed = toReviewLive(input)
  const live = { ...reviewed.live, comments: optimistic.shown(reviewed.live.comments) }
  const known = useKnownComments(live.comments)
  const target = { deck: input.deck, point: input.point, branch: input.block.branch }

  /** Sends a reply and settles once adiff has it and the review is read again. */
  const sendReply = (root: Parameters<ThreadActions['handleReply']>[0], body: string) => {
    const { seenAt: _unseen, key: _key, ...replied } = root

    return optimistic.write(
      written({ ...replied, body, parent: root.id, resolved: false }, reviewed.live.comments),
      async () => {
        await replyReviewComment({ data: { ...target, id: root.id, body } })

        return null
      },
      `Your reply did not reach adiff ("${body}")`,
    )
  }

  const actions: ThreadActions = {
    ...known,
    // The reply shows at once, so the box closes without waiting for adiff.
    handleReply: (root, body) => {
      void sendReply(root, body)

      return Promise.resolve()
    },
    handleResolve: async (root, resolved) => {
      await optimistic.settle(
        { id: root.id, resolved },
        () => settleReviewComment({ data: { ...target, id: root.id, settled: resolved } }),
        resolved ? 'The thread was not resolved' : 'The thread was not reopened',
      )
    },
  }

  /** `isNewOnly`: a diff since review, whose old lines are the reviewed version's, not the base's. */
  const forFile = (
    key: string,
    file: { path: string; rows: RenderedRow[]; isNewOnly: boolean },
  ): FileSelection => {
    const { path, rows, isNewOnly } = file
    const state = lines.forFile(key, rows, isNewOnly)

    return {
      ...state,
      path,
      handlePost: (body: string) => {
        const picked = state.selected ? getPicked(rows, state.selected, isNewOnly) : null

        if (picked === null) {
          return Promise.resolve()
        }

        const refs = { from: toRefText(picked.from), to: toRefText(picked.to) }

        const writing = written(
          { ...getShownAt(picked), point: input.point, revision: reviewed.revision, path, body },
          reviewed.live.comments,
        )

        lines.clear()

        void optimistic.write(
          writing,
          async () => {
            const posted = await postReviewComment({
              data: { ...target, path, ...refs, body },
            })

            return posted.id
          },
          `Your comment did not reach adiff ("${body}")`,
        )

        return Promise.resolve()
      },
    }
  }

  return {
    revision: reviewed.revision,
    live,
    actions,
    sendReply,
    forFile,
    failure: optimistic.failure,
    handleDismissFailure: optimistic.dismiss,
  }
}

export { useReviewComments }
