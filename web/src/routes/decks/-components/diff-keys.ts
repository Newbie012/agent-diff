import { DEFAULT_CONTEXT, getStepOpened, stepContext, withOpened } from '@/lib/review-context'
import { changeAround, moveRow, nextChange, nextOf } from '@/lib/review-cursor'
import type { RenderedRow } from '@/lib/view-types'

import type { FileSelection } from './diff-row'
import type { ReviewState } from './review-state'
import { toggledRun } from './use-fold-open'

interface DiffKeysInput {
  rows: RenderedRow[]
  threadRows: number[]
  /** The rows whose lines hold settled threads, which the diff leaves out. */
  settledRows: number[]
  selection: FileSelection | null
  state: ReviewState
}

const ordered = (from: number, to: number) => [Math.min(from, to), Math.max(from, to)] as const

const marked = (input: DiffKeysInput, anchor: number, row: number) => {
  const [from, to] = ordered(anchor, row)

  input.selection?.handleMark?.(from, to)

  return { ...input.state, anchor, row }
}

const moved = (input: DiffKeysInput, row: number) =>
  input.state.anchor === null ? { ...input.state, row } : marked(input, input.state.anchor, row)

const grown = (input: DiffKeysInput, offset: number) =>
  marked(input, input.state.anchor ?? input.state.row, moveRow(input.rows, input.state.row, offset))

const composed = (input: DiffKeysInput) => {
  const [from, to] = ordered(input.state.anchor ?? input.state.row, input.state.row)

  input.selection?.handleCompose?.(from, to)

  return { ...input.state, anchor: null }
}

const toggledMark = (input: DiffKeysInput) => {
  if (input.state.anchor === null) {
    return marked(input, input.state.row, input.state.row)
  }

  input.selection?.handleCancel()

  return { ...input.state, anchor: null }
}

const changeMarked = (input: DiffKeysInput) => {
  const [from, to] = changeAround(input.rows, input.state.row)

  return marked(input, from, to)
}

const backed = (input: DiffKeysInput) => {
  if (input.state.anchor !== null || input.selection?.selected !== null) {
    input.selection?.handleCancel()

    return { ...input.state, anchor: null }
  }

  return { ...input.state, focus: 'tree' as const }
}

/**
 * `l` on a fold opens ten more of its lines, or all of a short one, and on a line settled threads
 * sit on it opens them, as the terminal does.
 */
const openedFold = ({ rows, settledRows, state }: DiffKeysInput) => {
  const others = rows[state.row]?.others

  if (others !== undefined && !others.isOpen) {
    return toggledRun(state, { ...others, index: state.row })
  }

  const range = getStepOpened(rows[state.row])

  if (range === null) {
    return settledRows.includes(state.row)
      ? { ...state, settledAt: `${state.selected}#${String(state.row)}` }
      : state
  }

  return { ...state, opened: withOpened(state.opened, { path: state.selected, range }) }
}

/** The opened run of another layer's lines the cursor sits on or in: its fold's line and index. */
const openRunAt = (rows: RenderedRow[], row: number) => {
  const index = rows.findLastIndex((one, at) => at <= row && one.others?.isOpen === true)
  const others = rows[index]?.others

  return others === undefined || row > index + others.count ? undefined : { ...others, index }
}

/** Less context folds the file again, the lines opened out of its folds too. */
const lessContext = (state: ReviewState, context: ReviewState['context']) => ({
  ...state,
  context,
  opened: { ...state.opened, [state.selected]: [] },
})

const getDiffMove = (key: string, input: DiffKeysInput): (() => ReviewState) | undefined => {
  const { rows, threadRows, state } = input
  const run = openRunAt(rows, state.row)

  if (key === 'h' && run !== undefined) {
    return () => toggledRun(state, run)
  }

  return new Map<string, () => ReviewState>([
    ['j', () => moved(input, moveRow(rows, state.row, 1))],
    ['ArrowDown', () => moved(input, moveRow(rows, state.row, 1))],
    ['k', () => moved(input, moveRow(rows, state.row, -1))],
    ['ArrowUp', () => moved(input, moveRow(rows, state.row, -1))],
    ['g', () => moved(input, 0)],
    ['G', () => moved(input, Math.max(0, rows.length - 1))],
    ['}', () => moved(input, nextChange(rows, state.row, 1))],
    ['{', () => moved(input, nextChange(rows, state.row, -1))],
    ['n', () => moved(input, nextOf(threadRows, state.row, 1))],
    ['N', () => moved(input, nextOf(threadRows, state.row, -1))],
    ['v', () => toggledMark(input)],
    ['V', () => changeMarked(input)],
    ['c', () => composed(input)],
    ['Enter', () => composed(input)],
    ['Escape', () => backed(input)],
    ['l', () => openedFold(input)],
  ]).get(key)
}

const getGrowth = (event: Pick<KeyboardEvent, 'key' | 'shiftKey'>, input: DiffKeysInput) => {
  if (!event.shiftKey || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) {
    return undefined
  }

  return () => grown(input, event.key === 'ArrowDown' ? 1 : -1)
}

const getViewChange = (key: string, state: ReviewState): (() => ReviewState) | undefined =>
  new Map<string, () => ReviewState>([
    ['w', () => ({ ...state, isWrapped: !state.isWrapped })],
    ['+', () => ({ ...state, context: stepContext(state.context, 1) })],
    ['=', () => ({ ...state, context: stepContext(state.context, 1) })],
    ['-', () => lessContext(state, stepContext(state.context, -1))],
    ['_', () => lessContext(state, stepContext(state.context, -1))],
    [
      'F',
      () =>
        state.context === 'whole'
          ? lessContext(state, DEFAULT_CONTEXT)
          : { ...state, context: 'whole' as const },
    ],
    [
      'Tab',
      () => ({ ...state, focus: state.focus === 'tree' ? ('diff' as const) : ('tree' as const) }),
    ],
  ]).get(key)

export { getDiffMove, getGrowth, getViewChange }
export type { DiffKeysInput }
