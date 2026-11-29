import { Sparkle, UserRound } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { Hint } from '@/components/icon-button'
import { useNow } from '@/hooks/use-now'
import type { Comment, LiveState } from '@/lib/live-schema'
import { getRelativeTime } from '@/lib/relative-time'
import { cn } from '@/lib/utils'

import { Markdown } from './markdown'
import { Delivery, formatTime } from './message'

const Avatar = ({ isMine }: { isMine: boolean }) => (
  <span
    aria-hidden
    className={cn(
      'grid size-4 shrink-0 place-items-center rounded-full',
      isMine ? 'bg-secondary text-muted-foreground' : 'bg-claude/20 text-claude',
    )}
  >
    {isMine ? (
      <UserRound className='size-2.5' strokeWidth={2.5} />
    ) : (
      <Sparkle className='size-2.5' strokeWidth={2.5} />
    )}
  </span>
)

/** When, as a glance ("58m"); the full date is in the tooltip. */
const Ago = ({ at }: { at: string }) => {
  const now = useNow()

  return at === '' ? null : (
    <Hint label={formatTime(at)}>
      <time className='text-subtle' dateTime={at}>
        {getRelativeTime(at, now)}
      </time>
    </Hint>
  )
}

interface MessageProps {
  comment: Comment
  deck: string
  live: LiveState
  isLatest: boolean
  /** A phone's sheet reads at the body size iOS uses. */
  isLarge?: boolean
}

/** One message: a small avatar, the name in the text colour, a short time, then the words. */
const ThreadMessage = ({ comment, deck, live, isLatest, isLarge = false }: MessageProps) => {
  const isMine = comment.author === 'you'

  return (
    <div className='grid animate-enter gap-0.5'>
      <div className='flex items-center gap-1.5 text-xs'>
        <Avatar isMine={isMine} />
        <span className='font-medium text-foreground'>{isMine ? 'You' : 'Agent'}</span>
        <Ago at={comment.at} />
      </div>
      <Markdown
        className={cn('ps-5.5 wrap-anywhere', isLarge ? 'text-base/6' : 'text-sm/6')}
        deck={deck}
        text={comment.body}
      />
      {isMine && isLatest ? (
        <div className='ps-5.5'>
          <Delivery comment={comment} live={live} />
        </div>
      ) : null}
    </div>
  )
}

/** What the agent says it is doing on a thread it took, in place of an answer not yet written. */
const Doing = ({ doing }: { doing: Comment['doing'] }) =>
  doing === undefined ? null : (
    <div className='flex animate-enter items-center gap-1.5 text-xs text-muted-foreground'>
      <Avatar isMine={false} />
      <span className='min-w-0 truncate'>{doing.body}</span>
      <Ago at={doing.at} />
    </div>
  )

/** Messages the card folds: everything between the first and the newest exchange. */
const FOLD_PAST = 3
const KEPT_AT_END = 2

const splitMessages = (all: readonly Comment[]) =>
  all.length <= FOLD_PAST
    ? { first: all, middle: [], last: [] }
    : { first: all.slice(0, 1), middle: all.slice(1, -KEPT_AT_END), last: all.slice(-KEPT_AT_END) }

/** The middle of a long thread, folded to one line that opens it. */
const Middle = ({ count, children }: { count: number; children: ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false)

  return count === 0 ? null : (
    <>
      <button
        aria-expanded={isOpen}
        className='flex w-full items-center gap-2.5 text-xs text-muted-foreground hover:text-foreground'
        onClick={() => {
          setIsOpen(!isOpen)
        }}
        type='button'
      >
        <span className='h-px flex-1 bg-border' />
        {isOpen
          ? 'Fewer messages'
          : `${String(count)} more ${count === 1 ? 'message' : 'messages'}`}
        <span className='h-px flex-1 bg-border' />
      </button>
      <div className='fold' data-open={isOpen ? '' : undefined} inert={!isOpen}>
        <div className='grid gap-3'>{children}</div>
      </div>
    </>
  )
}

export { Ago, Avatar, Doing, Middle, splitMessages, ThreadMessage }
