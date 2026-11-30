import type { Comment, LiveState } from './review-schema.ts'
import type { RenderedReview, ReviewThread } from './view-types.ts'

const getRootAt = (thread: ReviewThread) => thread.at || (thread.turns[0]?.at ?? '')

const getSeenAt = (thread: ReviewThread, after: string) =>
  thread.turns.find((turn) => turn.voice === 'agent' && turn.at >= after)?.at

const withSeen = (comment: Comment, seenAt: string | undefined): Comment => {
  const { seenAt: _dropped, ...rest } = comment

  return seenAt === undefined ? rest : { ...rest, seenAt }
}

const toRoot = (thread: ReviewThread) => {
  const at = getRootAt(thread)

  return withSeen(
    {
      id: thread.id,
      path: thread.file,
      side: thread.side,
      start: thread.start,
      end: thread.end,
      code: thread.snippet,
      body: thread.body,
      author: 'you',
      parent: null,
      at,
      resolved: thread.isSettled,
      stand: thread.stand,
      doing: thread.doing,
      isOutdated: thread.isOutdated ? true : undefined,
    },
    getSeenAt(thread, at),
  )
}

/**
 * Whether a thread is drawn on its line: never once the branch moved past its code, nor about the
 * branch. In the layers rail it is drawn in any layer that shows its line, faint lines of another
 * layer included, so a comment written on such a line stays where it was written.
 */
const isDrawn = (thread: ReviewThread) =>
  thread.state !== 'removed' && !thread.isMovedPast && !thread.isAboutBranch

/** A thread as the comment card draws it, its root and every turn, wherever it is drawn. */
const toThreadComments = (thread: ReviewThread): { root: Comment; replies: Comment[] } => {
  const root = toRoot(thread)

  return {
    root,
    replies: thread.turns.map((turn, index): Comment =>
      withSeen(
        {
          ...root,
          id: `${thread.id}~${String(index)}`,
          body: turn.body,
          author: turn.voice === 'agent' ? 'claude' : 'you',
          parent: thread.id,
          at: turn.at,
          choices: turn.choices,
        },
        turn.voice === 'agent' ? undefined : getSeenAt(thread, turn.at),
      ),
    ),
  }
}

const toComments = (threads: ReviewThread[]): Comment[] =>
  threads.flatMap((thread) => {
    if (!isDrawn(thread)) {
      return []
    }

    const { root, replies } = toThreadComments(thread)

    return [root, ...replies]
  })

/** The review's threads as the diff draws comments; a thread the agent took reads as seen. */
const toReviewLive = (block: RenderedReview): LiveState => ({
  seen: block.threads.filter((thread) => thread.isTaken).map((thread) => thread.id),
  comments: toComments(block.threads),
})

/** A thread as the comment card draws it, with any reply still on its way to adiff. */
const toPlacedThread = (thread: ReviewThread, where: { comments: Comment[] }) => {
  const { root, replies } = toThreadComments(thread)
  const known = new Set(replies.map((reply) => reply.body))

  const sending = where.comments.filter(
    (comment) => comment.parent === thread.id && !known.has(comment.body),
  )

  return { root, replies: [...replies, ...sending], isOutdated: false }
}

export { toComments, toPlacedThread, toReviewLive, toThreadComments }
