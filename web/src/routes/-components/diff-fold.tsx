import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

import { Hint } from '@/components/icon-button'
import { Kbd } from '@/components/ui/kbd'
import { cn } from '@/lib/utils'
import type { RenderedRow, RowFold } from '@/lib/view-types'

/** How many lines a fold's arrow opens at a time. */
const FOLD_PAGE = 20

interface FoldOpening {
  range: readonly [number, number]
  /** The fold's index among the shown rows, and whether this opens all of it. */
  index: number
  isWhole: boolean
}

type OpenFold = (opening: FoldOpening) => void

/** Set by a review's diff, where lines can be opened; a code block's diff leaves it unset. */
const FoldContext = createContext<OpenFold | null>(null)

const lines = (count: number) => `${String(count)} ${count === 1 ? 'line' : 'lines'}`

const FoldButton = ({
  label,
  range,
  index,
  fold,
  children,
}: {
  label: string
  range: readonly [number, number]
  index: number
  fold: RowFold
  children: ReactNode
}) => {
  const open = useContext(FoldContext)

  return (
    <Hint label={label}>
      <button
        aria-label={label}
        className='inline-flex h-5 items-center gap-1 rounded-sm px-1 text-subtle hover:bg-muted hover:text-foreground focus-visible:text-foreground max-md:h-11 max-md:min-w-11 max-md:justify-center max-md:rounded-md max-md:px-2.5'
        onClick={() => {
          open?.({ range, index, isWhole: range[1] - range[0] + 1 >= fold.count })
        }}
        type='button'
      >
        {children}
      </button>
    </Hint>
  )
}

/**
 * The arrows open the next lines after the code above the fold and before the code below it, as
 * GitHub's do: a fold at the top of the file has only the one toward its code, and one at the
 * bottom only the other. A short fold opens whole.
 */
const FoldButtons = ({ fold, index }: { fold: RowFold; index: number }) => {
  const shared = { index, fold }
  const below = [fold.first, Math.min(fold.last, fold.first + FOLD_PAGE - 1)] as const
  const above = [Math.max(fold.first, fold.last - FOLD_PAGE + 1), fold.last] as const

  if (fold.count <= FOLD_PAGE) {
    return (
      <FoldButton
        {...shared}
        label={`Show lines ${String(fold.first)}–${String(fold.last)}`}
        range={[fold.first, fold.last]}
      >
        {`⋯ Show ${lines(fold.count)}`}
      </FoldButton>
    )
  }

  return (
    <>
      {fold.isTop ? null : (
        <FoldButton
          {...shared}
          label={`Show lines ${String(below[0])}–${String(below[1])}`}
          range={below}
        >
          <ChevronDown className='size-3.5' />
        </FoldButton>
      )}
      {fold.isBottom ? null : (
        <FoldButton
          {...shared}
          label={`Show lines ${String(above[0])}–${String(above[1])}`}
          range={above}
        >
          <ChevronUp className='size-3.5' />
        </FoldButton>
      )}
      <FoldButton
        {...shared}
        label={`Show lines ${String(fold.first)}–${String(fold.last)}`}
        range={[fold.first, fold.last]}
      >
        {`⋯ Show all ${lines(fold.count)}`}
      </FoldButton>
    </>
  )
}

/** A fold of unchanged lines: how many it hides, and what opens them when the diff allows it. */
const FoldRow = ({
  fold,
  index,
  isCursor,
}: {
  fold: RowFold
  index: number
  isCursor: boolean
}) => {
  const open = useContext(FoldContext)

  return (
    <div
      className={cn(
        'flex items-center gap-1 px-3 py-0.5 text-subtle max-md:gap-2 max-md:px-1 max-md:py-0',
        isCursor && 'review-cursor',
      )}
      data-fold-row={index}
    >
      {open === null ? `⋯ ${lines(fold.count)} hidden` : <FoldButtons fold={fold} index={index} />}
    </div>
  )
}

interface RunToggle {
  range: readonly [number, number]
  /** The fold's index among the shown rows, how many lines it holds, and whether they show. */
  index: number
  count: number
  isOpen: boolean
}

type ToggleRun = (toggle: RunToggle) => void

/** Set by a review's diff, where another layer's lines can be opened in place. */
const RunContext = createContext<ToggleRun | null>(null)

const getRangeSaid = ([first, last]: readonly [number, number]) =>
  first === last ? String(first) : `${String(first)}–${String(last)}`

type RunRow = RenderedRow & { others: NonNullable<RenderedRow['others']> }

/**
 * A fold of another layer's lines: the whole line opens them in place, quiet, and folds them
 * again. The chevron sits in the column of the + and − signs; holding ⌘ names the key.
 */
const RunFoldRow = ({
  row,
  index,
  isCursor,
}: {
  row: RunRow
  index: number
  isCursor: boolean
}) => {
  const toggle = useContext(RunContext)
  const { range, count, isOpen } = row.others
  const action = isOpen ? 'Hide lines' : 'Show lines'
  const Chevron = isOpen ? ChevronDown : ChevronRight

  return (
    <button
      aria-expanded={isOpen}
      aria-label={`${action}: ${row.code}`}
      className={cn(
        'group/run diff-row w-full items-center py-1 text-start text-subtle diff-fold-row hover:bg-row-hover',
        isCursor && 'review-cursor',
      )}
      data-run-row={index}
      disabled={toggle === null}
      onClick={() => {
        toggle?.({ range, index, count, isOpen })
      }}
      type='button'
    >
      <span className='col-span-2 col-start-2 justify-self-end diff-fold-range text-end whitespace-nowrap tabular-nums'>
        {getRangeSaid(range)}
      </span>
      <span
        aria-hidden
        className='col-start-4 grid size-4.5 place-items-center place-self-center rounded-sm group-hover/run:bg-secondary group-hover/run:text-foreground'
      >
        <Chevron className={cn('size-3', !isOpen && 'opacity-0 group-hover/run:opacity-100')} />
      </span>
      <span className='col-start-5 flex items-center gap-3 pe-4 font-sans text-xs'>
        {row.code}
        <span aria-hidden className='h-px min-w-8 flex-1 bg-border' />
        <span className='sticky inset-e-4 key-hint items-center gap-1.5 text-muted-foreground'>
          {action}
          <Kbd>{isOpen ? 'h' : 'l'}</Kbd>
        </span>
      </span>
    </button>
  )
}

export { FoldContext, FoldRow, RunContext, RunFoldRow }
export type { FoldOpening, OpenFold, RunToggle, ToggleRun }
