import type { RefObject } from 'react'

import { isPhone } from '@/hooks/use-is-phone'
import { useWindowEvent } from '@/hooks/use-window-event'
import { openEditorAt } from '@/lib/editor-link'
import { PANEL_KEYS } from '@/lib/review-panel'
import {
  toggleNoted,
  toggleOthersShown,
  toggleReadDimmed,
  toggleScoped,
} from '@/lib/review-prefs-store'
import type { TreeRow } from '@/lib/review-tree'
import { isTyping } from '@/lib/shortcuts'

import { getDiffMove, getGrowth, getViewChange } from './diff-keys'
import type { DiffKeysInput } from './diff-keys'
import {
  getCursorLayer,
  moveCursor,
  setCursorLayerOpen,
  stepFile,
  switchRail,
} from './review-state'
import type { ReviewState } from './review-state'

interface ReviewKeysInput {
  paneRef: RefObject<HTMLElement | null>
  rows: TreeRow[]
  order: readonly string[]
  hasLayers: boolean
  rowsFor: (next: ReviewState) => TreeRow[]
  layerOf: (path: string) => number
  state: ReviewState
  setState: (next: ReviewState) => void
  onToggleReviewed: (layer: number | null) => void
  onOpenPull: () => void
  onAskLayers: () => void
  onSettleRead: () => void
  onSendDrafts: () => void
  onToggleSince: () => void
  /** `T`: the threads view fills the middle, or the diff again. */
  onTurn: () => ReviewState
  shown: Omit<Parameters<typeof openEditorAt>[0], 'row'>
  diff: Omit<DiffKeysInput, 'state'>
}

const getTransition = (
  key: string,
  { rows, order, state, hasLayers, rowsFor, layerOf, onTurn }: ReviewKeysInput,
) => {
  const moves = new Map<string, () => ReviewState>([
    ['T', onTurn],
    ['j', () => moveCursor(state, { rows, offset: 1 })],
    ['ArrowDown', () => moveCursor(state, { rows, offset: 1 })],
    ['k', () => moveCursor(state, { rows, offset: -1 })],
    ['ArrowUp', () => moveCursor(state, { rows, offset: -1 })],
    [']', () => stepFile(state, { order, offset: 1, rows })],
    ['M', () => stepFile(state, { order, offset: 1, rows })],
    ['[', () => stepFile(state, { order, offset: -1, rows })],
    ['f', () => ({ ...state, isHidingReviewed: !state.isHidingReviewed })],
    ['a', () => ({ ...state, isPanelOpen: !state.isPanelOpen })],
    ['b', () => ({ ...state, dialog: 'base' as const })],
    ['/', () => ({ ...state, dialog: 'search' as const })],
    ['?', () => ({ ...state, dialog: 'keys' as const })],
    [',', () => ({ ...state, dialog: 'settings' as const })],
    ['s', () => switchRail(state, { rowsFor, layerOf, hasLayers })],
    ...(state.isLayered
      ? [
          ['h', () => setCursorLayerOpen(state, false)] as const,
          ['l', () => setCursorLayerOpen(state, true)] as const,
        ]
      : []),
  ])

  return moves.get(key)
}

const getEffect = (key: string, input: ReviewKeysInput) =>
  new Map<string, () => void>([
    [
      'm',
      () => {
        input.onToggleReviewed(input.state.isLayered ? getCursorLayer(input.state) : null)
      },
    ],
    [
      'M',
      () => {
        input.onToggleReviewed(input.state.isLayered ? getCursorLayer(input.state) : null)
      },
    ],
    ['p', input.onOpenPull],
    ['L', input.onAskLayers],
    ['D', input.onSettleRead],
    ['C', input.onSendDrafts],
    ['r', input.onToggleSince],
    ['S', toggleScoped],
    ['I', toggleNoted],
    ['O', toggleOthersShown],
    ['Q', toggleReadDimmed],
    [
      'e',
      () => {
        openEditorAt({ ...input.shown, row: input.state.row })
      },
    ],
    [
      's',
      () => {
        input.paneRef.current?.focus({ preventScroll: true })
      },
    ],
  ]).get(key)

/** The review panel answers its own keys while it holds the focus. */
const isPanelKey = (event: KeyboardEvent) =>
  PANEL_KEYS.has(event.key) &&
  (document.activeElement?.closest('[data-review-panel]') ?? null) !== null

/** The keys the threads view answers while it fills the middle (`useThreadsKeys`). */
const THREADS_KEYS: ReadonlySet<string> = new Set([
  'j',
  'k',
  'ArrowDown',
  'ArrowUp',
  '[',
  ']',
  'd',
  'Enter',
  'R',
])

const isForPane = (event: KeyboardEvent, { state }: ReviewKeysInput) =>
  state.dialog === null &&
  !isPanelKey(event) &&
  !(state.lead === 'threads' && THREADS_KEYS.has(event.key)) &&
  !isTyping(event.target) &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.altKey

/** Keeps the diff cursor in view. Another file opens where the reader left it, so it is left be. */
const keepRowInView = (
  paneRef: RefObject<HTMLElement | null>,
  { was, next }: { was: ReviewState; next: ReviewState },
) => {
  if (next.focus !== 'diff' || next.selected !== was.selected) {
    return
  }

  requestAnimationFrame(() => {
    paneRef.current
      ?.querySelector(`[data-review-row="${String(next.row)}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  })
}

const TREE_ONLY = new Set(['j', 'k', 'ArrowDown', 'ArrowUp'])

/** A key as the pane reads it: pressed on the keyboard, or by a button on a phone. */
type Press = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>

/** `esc` in a diff opened from the threads view goes back to the thread it was opened from. */
const getBackToThreads = (event: Press, { state, diff }: ReviewKeysInput) =>
  event.key === 'Escape' &&
  state.lead === 'diff' &&
  state.isBackToThreads &&
  state.anchor === null &&
  (diff.selection?.composerAt ?? null) === null
    ? () => ({ ...state, lead: 'threads' as const, isBackToThreads: false })
    : undefined

const getReviewStep = (event: Press, input: ReviewKeysInput) => {
  const diff = { ...input.diff, state: input.state }

  if (input.state.focus === 'diff') {
    const step = getGrowth(event, diff) ?? getDiffMove(event.key, diff)

    if (step !== undefined) {
      return step
    }
  }

  const view = getViewChange(event.key, input.state)

  if (view !== undefined) {
    return view
  }

  return input.state.focus === 'diff' && TREE_ONLY.has(event.key)
    ? undefined
    : getTransition(event.key, input)
}

const getStep = (event: Press, input: ReviewKeysInput) =>
  getBackToThreads(event, input) ?? getReviewStep(event, input)

const answer = (event: Press, input: ReviewKeysInput) => {
  const transition = getStep(event, input)
  const effect = getEffect(event.key, input)

  if (transition === undefined && effect === undefined) {
    return
  }

  event.preventDefault()

  if (transition !== undefined) {
    const next = transition()

    input.setState(next)
    keepRowInView(input.paneRef, { was: input.state, next })
  }

  effect?.()
}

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

/**
 * Taps on a phone select lines as `v` and the arrows do: the first tap selects a line, the next
 * grows the selection to the tapped line, and a tap on the one selected line clears it. A comment
 * being written keeps its lines.
 */
const tapRow = (row: number, { state, setState, diff }: ReviewKeysInput) => {
  const { selection } = diff

  if (selection?.composerAt !== null) {
    return
  }

  const anchor = state.anchor ?? row

  if (state.anchor === row && state.row === row) {
    selection.handleCancel()
    setState({ ...state, anchor: null, row })

    return
  }

  selection.handleMark?.(Math.min(anchor, row), Math.max(anchor, row))
  setState({ ...state, focus: 'diff', anchor, row })
}

const useReviewKeys = (input: ReviewKeysInput) => {
  useWindowEvent('keydown', (event) => {
    if (isForPane(event, input)) {
      answer(event, input)
    }
  })

  useWindowEvent('click', (event) => {
    const row = getTappedRow(event, input.paneRef)

    if (row !== null) {
      tapRow(row, input)
    }
  })

  /**
   * Does what the key does, for the buttons that stand for keys on a touch screen. A button in a
   * sheet closes the sheet first, so the key acts on the review as the keyboard would.
   */
  return (key: string) => {
    const press = { key, shiftKey: false, preventDefault: () => {} }
    const closed = { ...input, state: { ...input.state, dialog: null } }

    if (input.state.dialog !== null && getStep(press, closed) === undefined) {
      input.setState(closed.state)
    }

    answer(press, closed)
  }
}

export { THREADS_KEYS, useReviewKeys }
