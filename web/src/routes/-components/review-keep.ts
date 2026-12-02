import type { KeptLine, KeptReview, KeptScroll } from '@/lib/review-keep-store'
import type { RenderedRow, ReviewOutline } from '@/lib/view-types'

import { getRowIndex, getTopRow } from './diff-row-boxes'
import { getAncestors, getInitialState } from './review-state'
import type { ReviewState } from './review-state'
import { placeRow } from './scope-place'
import type { ScopeFile } from './scope-place'

interface Restored {
  state: ReviewState
  scroll: KeptScroll | null
  rail: number
}

/** The file to open in place of one no longer in the diff: the first one after its name, else the last. */
const getNearestPath = (order: string[], wanted: string) =>
  order.includes(wanted) ? wanted : (order.find((path) => path > wanted) ?? order.at(-1) ?? '')

const getLayerOf = (outline: ReviewOutline, path: string) =>
  Math.max(
    0,
    outline.layers.findIndex((layer) => layer.files.includes(path)),
  )

const getCursor = (
  outline: ReviewOutline,
  { selected, isLayered }: Pick<ReviewState, 'selected' | 'isLayered'>,
) => (isLayered ? `layer:${String(getLayerOf(outline, selected))}:${selected}` : `file:${selected}`)

const restoreKept = (kept: KeptReview, outline: ReviewOutline): Restored => {
  const initial = getInitialState(outline)

  const selected = getNearestPath(outline.order, kept.selected)

  if (selected === '') {
    return { state: initial, scroll: null, rail: 0 }
  }

  const isSame = selected === kept.selected && kept.head === outline.head.sha
  const isLayered = kept.isLayered && outline.layers.length > 0
  const ancestors = new Set(getAncestors(selected))

  const state: ReviewState = {
    ...initial,
    selected,
    cursor: isSame ? kept.cursor : getCursor(outline, { selected, isLayered }),
    collapsed: new Set(kept.collapsed.filter((dir) => !ancestors.has(dir))),
    isHidingReviewed: kept.isHidingReviewed,
    isLayered,
    layerOpen: isSame ? kept.layerOpen : {},
    isPanelOpen: kept.isPanelOpen,
    focus: kept.focus,
    row: isSame ? kept.row : 0,
    context: kept.context,
    opened: kept.head === outline.head.sha ? kept.opened : {},
    isWrapped: kept.isWrapped,
    lead: kept.lead,
    pile: kept.pile,
    threadAt: kept.threadAt,
  }

  return {
    state,
    scroll: kept.scroll?.path === selected ? kept.scroll : null,
    rail: kept.rail,
  }
}

const toKept = (
  state: ReviewState,
  { head, scroll, rail }: Omit<Restored, 'state'> & { head: string },
): KeptReview => ({
  version: 1,
  head,
  selected: state.selected,
  cursor: state.cursor,
  collapsed: [...state.collapsed],
  isHidingReviewed: state.isHidingReviewed,
  isLayered: state.isLayered,
  layerOpen: { ...state.layerOpen },
  isPanelOpen: state.isPanelOpen,
  focus: state.focus,
  row: state.row,
  context: state.context,
  opened: Object.fromEntries(
    Object.entries(state.opened).map(([path, ranges]) => [
      path,
      ranges.map(([first, last]): [number, number] => [first, last]),
    ]),
  ),
  isWrapped: state.isWrapped,
  lead: state.lead,
  pile: state.pile === null ? null : state.pile.map((entry) => ({ ...entry })),
  threadAt: state.threadAt,
  scroll,
  rail,
})

const measureDiff = (
  container: HTMLElement,
  file: { path: string; fingerprint: string; rows: RenderedRow[] },
): KeptScroll => {
  const shown = getTopRow(container)
  const row = shown === null ? undefined : file.rows[getRowIndex(shown)]

  return {
    path: file.path,
    fingerprint: file.fingerprint,
    top: container.scrollTop,
    line: row === undefined ? null : { old: row.old, new: row.new },
    offset:
      shown === null || row === undefined
        ? null
        : shown.getBoundingClientRect().top - container.getBoundingClientRect().top,
  }
}

const getDistance = (row: RenderedRow, line: KeptLine) => {
  if (line.new !== null && row.new !== null) {
    return Math.abs(row.new - line.new)
  }

  return line.old !== null && row.old !== null
    ? Math.abs(row.old - line.old)
    : Number.POSITIVE_INFINITY
}

const getNearestRow = (rows: RenderedRow[], line: KeptLine) =>
  rows.reduce<{ index: number; distance: number }>(
    (best, row, index) => {
      const distance = getDistance(row, line)

      return distance < best.distance ? { index, distance } : best
    },
    { index: -1, distance: Number.POSITIVE_INFINITY },
  ).index

const scrollToLine = (container: HTMLElement, file: ScopeFile, line: KeptLine | null) => {
  const index = line === null ? -1 : getNearestRow(file.rows, line)

  if (index === -1) {
    container.scrollTop = 0

    return
  }

  placeRow(container, file, index)
}

/** Frames to wait for a chunk the browser skipped to be drawn, before the pixel is used instead. */
const DRAW_FRAMES = 8

/**
 * A skipped chunk's rows answer with boxes that do not match the chunk, so the chunk is brought
 * into view first and its row placed once it is drawn.
 */
const putRow = (
  container: HTMLElement,
  { index, offset, frames }: { index: number; offset: number; frames: number },
) => {
  const row = container.querySelector(`[data-review-row="${String(index)}"]`)

  if (row === null) {
    return false
  }

  const chunk = row.closest('.diff-chunk')

  if (chunk !== null && frames > 0 && !row.checkVisibility({ contentVisibilityAuto: true })) {
    container.scrollTop += chunk.getBoundingClientRect().top - container.getBoundingClientRect().top

    requestAnimationFrame(() => {
      putRow(container, { index, offset, frames: frames - 1 })
    })

    return true
  }

  container.scrollTop +=
    row.getBoundingClientRect().top - container.getBoundingClientRect().top - offset

  return true
}

const placeDiff = (
  container: HTMLElement,
  { scroll, file }: { scroll: KeptScroll; file: ScopeFile & { fingerprint: string } },
) => {
  if (scroll.fingerprint !== file.fingerprint) {
    scrollToLine(container, file, scroll.line)

    return
  }

  const index = scroll.line === null ? -1 : getNearestRow(file.rows, scroll.line)

  const isPut =
    scroll.offset !== null &&
    putRow(container, { index, offset: scroll.offset, frames: DRAW_FRAMES })

  if (!isPut) {
    container.scrollTop = scroll.top
  }
}

/** How long a restored place is held while the page settles. */
const HOLD_MS = 3000
const LET_GO = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const

/**
 * The rows settle after the first placement, so the remembered line goes back on each resize. The
 * rows above it are only guessed at until drawn, one line each, so the line, not the pixel, is kept.
 */
const watchRows = (container: HTMLElement, { scroll, file }: Parameters<typeof placeDiff>[1]) => {
  const state = { isFirst: true }

  const observer = new ResizeObserver(() => {
    if (state.isFirst) {
      state.isFirst = false
    } else {
      placeDiff(container, { scroll, file })
    }
  })

  observer.observe(container.querySelector('[data-review-rows]') ?? container)

  return observer
}

/**
 * A restored diff opens in place, without the slide a tap gives it, and keeps its line while
 * fonts, wrapped lines and a phone's thread cards change the rows' heights: until the reader
 * touches the page or a few seconds pass.
 */
const holdPlace = (container: HTMLElement, at: Parameters<typeof placeDiff>[1]) => {
  for (const animation of container.getAnimations()) {
    animation.finish()
  }

  placeDiff(container, at)

  const observer = watchRows(container, at)

  const stop = () => {
    observer.disconnect()

    for (const name of LET_GO) {
      globalThis.removeEventListener(name, stop, true)
    }
  }

  for (const name of LET_GO) {
    globalThis.addEventListener(name, stop, { capture: true, passive: true })
  }

  globalThis.setTimeout(stop, HOLD_MS)
}

export { holdPlace, measureDiff, placeDiff, restoreKept, toKept }
export type { Restored }
