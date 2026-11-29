import type { ReactNode } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { CommentMark, ThreadStand } from '@/lib/mark-types'
import { getMarkSaid, STAND_MARKS, STAND_TITLES } from '@/lib/thread-stand'
import { cn } from '@/lib/utils'

const STAND_TONES: Record<ThreadStand, string> = {
  gone: '',
  settled: 'text-stand-settled',
  filed: 'text-stand-filed',
  waiting: 'text-stand-waiting',
  answered: 'text-stand-answered',
  asked: 'text-stand-asked',
}

const RING = <circle cx='6' cy='6' fill='none' r='4.25' stroke='currentColor' strokeWidth='1.5' />

const GLYPHS: Record<ThreadStand, ReactNode> = {
  gone: null,
  filed: RING,
  waiting: (
    <>
      {RING}
      <circle cx='6' cy='6' fill='currentColor' r='1.75' />
    </>
  ),
  answered: <circle cx='6' cy='6' fill='currentColor' r='5' />,
  asked: (
    <>
      <circle cx='6' cy='6' fill='none' r='5' stroke='currentColor' strokeWidth='1' />
      <circle cx='6' cy='6' fill='currentColor' r='3' />
    </>
  ),
  settled: (
    <path
      d='M2.25 6.25 4.75 8.75 9.75 3.25'
      fill='none'
      stroke='currentColor'
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth='1.75'
    />
  ),
}

const StandGlyph = ({ stand }: { stand: ThreadStand }) => (
  <svg aria-hidden className='size-2.5' shapeRendering='geometricPrecision' viewBox='0 0 12 12'>
    {GLYPHS[stand]}
  </svg>
)

const StandMark = ({ stand, said = null }: { stand: ThreadStand; said?: string | null }) => {
  if (stand === 'gone') {
    return <span aria-hidden className='stand-slot' />
  }

  const label = said ?? STAND_TITLES[stand]

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn('stand-slot', STAND_TONES[stand])}
            data-glyph={STAND_MARKS[stand]}
            data-stand={stand}
          />
        }
      >
        <StandGlyph stand={stand} />
        <span className='sr-only'>{label}</span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** The open comments on a row: the loudest mark and how many, in its colour. */
const OpenMark = ({ threads }: { threads: CommentMark }) =>
  threads.open > 0 ? (
    <span className='inline-flex items-center gap-0.5'>
      <StandMark said={getMarkSaid(threads)} stand={threads.stand} />
      <span
        aria-hidden
        className={cn('font-mono text-xs tabular-nums', STAND_TONES[threads.stand])}
      >
        {threads.open}
      </span>
    </span>
  ) : null

export { OpenMark, STAND_TONES, StandGlyph, StandMark }
