import { Check, CheckCheck } from 'lucide-react'

import { Hint } from '@/components/icon-button'
import { useNow } from '@/hooks/use-now'
import { isSeen } from '@/lib/deck-status'
import type { Comment, LiveState } from '@/lib/live-schema'
import { getRelativeTime } from '@/lib/relative-time'
import { cn } from '@/lib/utils'

import { Markdown } from './markdown'

interface MessageProps {
  deck: string
  comment: Comment
  live: LiveState
  revision: number
  isBubble?: boolean
  isLatest?: boolean
}

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

const getMeta = ({ comment, revision }: { comment: Comment; revision: number }) =>
  [
    comment.author === 'you' ? 'You' : 'Agent',
    comment.at === '' ? '' : formatTime(comment.at),
    comment.revision === revision ? '' : `on v${String(comment.revision)}`,
  ]
    .filter(Boolean)
    .join(' · ')

const getSeenLabel = (seenAt: string | undefined, now: number) => {
  if (seenAt === undefined) {
    return 'The agent picked up your comment'
  }

  const ago = getRelativeTime(seenAt, now)

  if (ago === 'now') {
    return 'Seen just now'
  }

  const isDate = /\d$/u.test(ago)

  return isDate ? `Seen ${ago}` : `Seen ${ago} ago`
}

const Delivery = ({ comment, live }: { comment: Comment; live: LiveState }) => {
  const now = useNow()

  if (!isSeen(live, comment)) {
    return (
      <span className='flex animate-fade-in items-center gap-1 text-xs text-subtle'>
        <Check aria-hidden className='size-3' />
        Sent
      </span>
    )
  }

  return (
    <Hint label={getSeenLabel(comment.seenAt, now)}>
      <span className='flex animate-fade-in items-center gap-1 text-xs text-subtle'>
        <CheckCheck aria-hidden className='size-3' />
        Seen
      </span>
    </Hint>
  )
}

const Message = ({
  deck,
  comment,
  live,
  revision,
  isBubble = false,
  isLatest = false,
}: MessageProps) => {
  const isMine = comment.author === 'you'

  return (
    <div
      className={cn(
        'grid animate-enter justify-items-start gap-1',
        isBubble && 'max-w-11/12 self-start',
        isBubble && isMine && 'justify-items-end self-end',
      )}
    >
      <div
        className={cn(
          'max-w-full',
          isBubble && 'rounded-md bg-bubble px-3 py-2',
          isBubble && isMine && 'bg-bubble-mine',
        )}
      >
        <div
          className={cn(
            'mb-0.5 text-xs text-muted-foreground',
            !isMine && 'text-claude',
            isBubble && isMine && 'text-end',
          )}
        >
          {getMeta({ comment, revision })}
        </div>
        <Markdown className='text-sm/6 wrap-anywhere' deck={deck} text={comment.body} />
      </div>
      {isMine && isLatest ? <Delivery comment={comment} live={live} /> : null}
    </div>
  )
}

export { Delivery, formatTime, Message }
