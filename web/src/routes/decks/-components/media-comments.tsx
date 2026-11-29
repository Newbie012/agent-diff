import { Hint } from '@/components/icon-button'
import { useKnownComments } from '@/hooks/use-known-comments'
import { getRevision } from '@/lib/deck-status'
import { postComment } from '@/lib/decks.functions'
import type { Comment, LiveState } from '@/lib/live-schema'
import { refreshLive } from '@/lib/live-store'
import type { PlacedThread } from '@/lib/threads'

import { CommentForm } from './comment-form'
import { getThreadActions } from './thread-actions'
import { LineThread } from './thread-card'

interface MediaAnchor {
  time: number | null
  pinX: number | null
  pinY: number | null
}

interface MediaCommentsProps {
  deck: string
  point: string
  live: LiveState
  media: string
  placeholder: string
  getAnchor: () => MediaAnchor
  onPosted?: () => void
  onSelect?: (root: Comment) => void
}

const getMediaThreads = (comments: Comment[], media: string): PlacedThread[] =>
  comments
    .filter((comment) => comment.parent === null && comment.media === media)
    .toSorted(
      (left, right) => (left.time ?? 0) - (right.time ?? 0) || left.at.localeCompare(right.at),
    )
    .map((root) => ({
      root,
      replies: comments.filter((comment) => comment.parent === root.id),
      isOutdated: false,
    }))

const MediaComments = ({
  deck,
  point,
  live,
  media,
  placeholder,
  getAnchor,
  onPosted: handlePosted,
  onSelect: handleSelect,
}: MediaCommentsProps) => {
  const revision = getRevision(live, point)
  const threads = getMediaThreads(live.comments, media)
  const known = useKnownComments(live.comments)
  const actions = getThreadActions(deck, known)

  const post = async (body: string) => {
    await postComment({
      data: {
        deck,
        point,
        revision,
        path: null,
        side: 'new',
        start: null,
        end: null,
        code: '',
        body,
        parent: null,
        media,
        ...getAnchor(),
      },
    })

    handlePosted?.()
    await refreshLive(deck)
  }

  return (
    <div className='grid gap-2'>
      {threads.map((thread, index) => (
        <div className='grid gap-1' key={thread.root.id}>
          {handleSelect === undefined ? null : (
            <Hint label='Show this spot on the snapshot'>
              <button
                className='w-fit text-xs hover-text'
                onClick={() => {
                  handleSelect(thread.root)
                }}
                type='button'
              >
                {`#${String(index + 1)} · show`}
              </button>
            </Hint>
          )}
          <LineThread
            actions={actions}
            deck={deck}
            live={live}
            revision={revision}
            thread={thread}
          />
        </div>
      ))}
      <CommentForm deck={deck} onSubmit={post} placeholder={placeholder} submitLabel='Comment' />
    </div>
  )
}

export { getMediaThreads, MediaComments }
export type { MediaAnchor }
