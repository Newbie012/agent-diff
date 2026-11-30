import { useCallback } from 'react'

import { withOpened } from '@/lib/review-context'
import { NO_RUNS, withLineOpened, withRun } from '@/lib/review-layer-runs'
import type { RenderedRow } from '@/lib/view-types'

import type { FoldOpening, RunToggle } from './diff-fold'
import type { ReviewState } from './review-state'
import type { ReviewPaneProps } from './use-review-model'

/**
 * Opens lines out of a fold of the selected file. The diff cursor stays on its line: rows below
 * the fold move down by the lines it opened, and by one less when the fold row itself goes.
 */
const useFoldOpen = ({ state, setState }: Pick<ReviewPaneProps, 'state' | 'setState'>) =>
  useCallback(
    ({ range, index, isWhole }: FoldOpening) => {
      const opened = range[1] - range[0] + 1
      const shift = isWhole ? opened - 1 : opened

      setState({
        ...state,
        opened: withOpened(state.opened, { path: state.selected, range }),
        row: state.row > index ? state.row + shift : state.row,
      })
    },
    [state, setState],
  )

/**
 * Opens a fold of another layer's lines in place, or folds them again. The cursor keeps its line:
 * rows below move by the lines opened or folded, and a cursor inside folded lines goes to the fold.
 */
const toggledRun = (
  state: ReviewState,
  { range, index, count, isOpen }: RunToggle,
): ReviewState => {
  const runs = withRun(state.runs[state.selected] ?? [], range)
  const isBelow = state.row > index + (isOpen ? count : 0)
  const inside = isOpen && state.row > index ? index : state.row

  return {
    ...state,
    runs: { ...state.runs, [state.selected]: runs },
    row: isBelow ? state.row + (isOpen ? -count : count) : inside,
  }
}

const useRunToggle = ({ state, setState }: Pick<ReviewPaneProps, 'state' | 'setState'>) =>
  useCallback(
    (toggle: RunToggle) => {
      setState(toggledRun(state, toggle))
    },
    [state, setState],
  )

/** What the diff's folds do when clicked: open unchanged lines, or another layer's lines. */
const useFolds = (props: Pick<ReviewPaneProps, 'state' | 'setState'>) => ({
  openFold: useFoldOpen(props),
  toggleRun: useRunToggle(props),
})

/**
 * The whole file, with `line` out of every fold: when another layer's change sits there, its line
 * opens in place, since the whole file still folds the other layers' lines.
 */
const widenedTo = (
  state: ReviewState,
  { path, line, rows }: { path: string; line: number; rows: RenderedRow[] },
): ReviewState => ({
  ...state,
  context: 'whole',
  runs: { ...state.runs, [path]: withLineOpened(state.runs[path] ?? NO_RUNS, { rows, line }) },
})

export { toggledRun, useFolds, widenedTo }
