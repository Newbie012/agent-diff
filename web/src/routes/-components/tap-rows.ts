import type { RefObject } from 'react'

import { useToast } from '@/components/ui/toast'
import { isPhone } from '@/hooks/use-is-phone'
import { useWindowEvent } from '@/hooks/use-window-event'

import type { DiffKeysInput } from './diff-keys'
import type { ReviewKeysInput } from './use-review-keys'

/** The diff row a tap on a phone lands on, unless it lands on code, a link or a button. */
const getTappedRow = (event: MouseEvent, paneRef: RefObject<HTMLElement | null>) => {
  const { target } = event

  if (!isPhone() || !(target instanceof Element) || paneRef.current?.contains(target) !== true) {
    return null
  }

  // A line number is a link to the editor, which a phone cannot open: there it selects the line.
  if (target.closest('[data-code], a:not([data-line-link]), button') !== null) {
    return null
  }

  const at = target.closest<HTMLElement>('[data-review-diff] [data-review-row]')?.dataset[
    'reviewRow'
  ]

  return at === undefined ? null : Number(at)
}

/** A row that stands for lines the reader cannot see: a fold, a gap between hunks, another layer's run. */
const isHiding = (row: DiffKeysInput['rows'][number]) =>
  row.op === 'gap' || (row.others !== undefined && !row.others.isOpen)

/** Where a tap grows the selection from: the tapped line alone when a fold lies between. */
const getAnchor = (rows: DiffKeysInput['rows'], anchor: number | null, row: number) => {
  if (anchor === null) {
    return row
  }

  const between = rows.slice(Math.min(anchor, row), Math.max(anchor, row) + 1)

  return between.some((one) => isHiding(one)) ? row : anchor
}

/** A tap that would grow the selection past folded lines, which selects the tapped line alone. */
const isPastFold = ({ state, diff }: ReviewKeysInput, row: number) =>
  diff.selection?.composerAt === null &&
  state.anchor !== null &&
  getAnchor(diff.rows, state.anchor, row) !== state.anchor

/**
 * Taps on a phone select lines as `v` and the arrows do: the first tap selects a line, the next
 * grows the selection to the tapped line, and a tap on the one selected line clears it. A comment
 * being written keeps its lines. A selection never takes in folded lines the reader has not seen:
 * a tap past a fold selects the tapped line alone.
 */
const tapRow = (row: number, { state, setState, diff }: ReviewKeysInput) => {
  const { selection } = diff

  if (selection?.composerAt !== null) {
    return
  }

  const anchor = getAnchor(diff.rows, state.anchor, row)

  if (state.anchor === row && state.row === row) {
    selection.handleCancel()
    setState({ ...state, anchor: null, row })

    return
  }

  selection.handleMark?.(Math.min(anchor, row), Math.max(anchor, row))
  setState({ ...state, focus: 'diff', anchor, row })
}

/** Taps on a phone's line numbers select lines (`tapRow`), and say why a fold stopped one. */
const useRowTaps = (input: ReviewKeysInput) => {
  const toast = useToast()

  useWindowEvent('click', (event) => {
    const row = getTappedRow(event, input.paneRef)

    if (row === null) {
      return
    }

    if (isPastFold(input, row)) {
      toast.add({ title: 'Open the folded lines to select across them' })
    }

    tapRow(row, input)
  })
}

export { useRowTaps }
