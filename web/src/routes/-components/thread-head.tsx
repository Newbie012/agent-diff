import type { ReactNode } from 'react'

import type { ThreadStand } from '@/lib/mark-types'
import type { Comment } from '@/lib/review-schema'
import { cn } from '@/lib/utils'

import { STAND_TONES, StandGlyph, StandMark } from './stand-mark'

/** What a card's head says, in the gutter's words but shorter. */
const CARD_WORDS: Record<ThreadStand, string> = {
  gone: 'Removed',
  settled: 'Settled',
  filed: 'Not picked up',
  waiting: 'Picked up',
  answered: 'Answered',
  asked: 'Waiting on you',
}

/** Blue only for answered and amber only for a question; the rest stay quiet. */
const WORD_TONES: Record<ThreadStand, string> = {
  gone: 'text-subtle',
  settled: 'font-normal text-subtle',
  filed: 'text-muted-foreground',
  waiting: 'text-muted-foreground',
  answered: 'text-stand-answered',
  asked: 'text-stand-asked',
}

/** A comment adiff has not placed yet carries no stand, so it is read from the thread itself. */
const getCardStand = (root: Comment, replies: readonly Comment[]): ThreadStand => {
  if (root.stand !== undefined) {
    return root.stand
  }

  if (root.resolved === true) {
    return 'settled'
  }

  if (replies.some((reply) => reply.author === 'claude')) {
    return 'answered'
  }

  return root.seenAt === undefined ? 'filed' : 'waiting'
}

const StandWord = ({ stand }: { stand: ThreadStand }) => (
  <>
    <StandMark stand={stand} />
    <span className={cn('font-medium', WORD_TONES[stand])}>{CARD_WORDS[stand]}</span>
  </>
)

/** The head: where the thread stands, and a plain tag when its code changed under it. */
const ThreadHead = ({
  stand,
  isOutdated,
  children,
}: {
  stand: ThreadStand
  isOutdated: boolean
  children?: ReactNode
}) => (
  <div className='flex h-8 items-center gap-1.5 border-b border-border px-3 text-xs'>
    <StandWord stand={stand} />
    {isOutdated ? (
      <span className='rounded-sm bg-secondary px-1.5 text-2xs text-muted-foreground'>
        Code changed
      </span>
    ) : null}
    <span className='flex-1' />
    {children}
  </div>
)

/** Settled threads on an open thread's line, which the diff leaves out. */
interface SettledHere {
  count: number
  handleOpen: () => void
}

/** The settled check in its own green, beside words that count settled threads. */
const SettledCheck = () => (
  <span className={cn('inline-grid shrink-0', STAND_TONES.settled)}>
    <StandGlyph stand='settled' />
  </span>
)

/** "2 settled here": the line's settled threads, which open over the code. */
const SettledHereLink = ({ here }: { here: SettledHere | null | undefined }) =>
  here === null || here === undefined ? null : (
    <button
      className='inline-flex items-center gap-1 text-subtle tabular-nums hover:text-foreground'
      onClick={here.handleOpen}
      type='button'
    >
      <SettledCheck />
      {`${String(here.count)} settled here`}
    </button>
  )

export { CARD_WORDS, getCardStand, SettledCheck, SettledHereLink, StandWord, ThreadHead }
export type { SettledHere }
