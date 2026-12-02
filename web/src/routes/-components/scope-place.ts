import { getReviewPrefs } from '@/lib/review-prefs-store'
import { getEnclosing, isWithin, SCOPE_MAX, toScopeLines } from '@/lib/scope-chain'
import type { ScopeLine } from '@/lib/scope-chain'

import {
  CHUNK,
  COVERED_PX,
  getChunks,
  getChunksIn,
  getHeadBottom,
  getLineHeight,
  getRowAt,
  getRowIndex,
  getRowsIn,
} from './diff-row-boxes'
import { getPlan } from './scope-plan'
import type { Plan, ScopeFile } from './scope-plan'

const DEEPEST = 32

/**
 * The rows on screen, measured from the top of the rows. A chunk off screen is never read: the
 * browser skips its rows, and they would answer with boxes that do not line up with the chunks
 * around them.
 */
interface Geometry {
  plan: Plan
  rows: number[]
  tops: number[]
  bottoms: number[]
  from: number
  to: number
  lineHeight: number
}

interface Stack {
  lines: ScopeLine[]
  push: number
  height: number
}

const NO_STACK: Stack = { lines: [], push: 0, height: 0 }

const measureGeometry = (
  { container, grid }: { container: HTMLElement; grid: HTMLElement },
  file: ScopeFile,
  top: number,
): Geometry => {
  const origin = grid.getBoundingClientRect().top
  const chunks = getChunks(grid)
  const band = { from: origin + top, to: container.getBoundingClientRect().bottom }
  const shown = getChunksIn(chunks, band)
  const rows = getRowsIn(shown)
  const boxes = rows.map((row) => row.getBoundingClientRect())
  const [first] = shown
  const last = shown.at(-1)

  return {
    plan: getPlan(file),
    rows: rows.map((row) => getRowIndex(row)),
    tops: boxes.map((box) => box.top - origin),
    bottoms: boxes.map((box) => box.bottom - origin),
    from: first === chunks[0] ? -Infinity : (first?.getBoundingClientRect().top ?? 0) - origin,
    to: last === chunks.at(-1) ? Infinity : (last?.getBoundingClientRect().bottom ?? 0) - origin,
    lineHeight: getLineHeight(container, rows),
  }
}

/** The measured rows still cover the stack at this top, so they need not be read again. */
const isCovering = (geometry: Geometry, top: number) =>
  top >= geometry.from && top + (SCOPE_MAX + 1) * geometry.lineHeight <= geometry.to

const getLineAt = (geometry: Geometry, at: number) => {
  const row = geometry.rows[at]

  return row === undefined ? null : (geometry.plan.lines[row] ?? null)
}

const getChainAt = (
  geometry: Geometry,
  file: ScopeFile,
  { at, top }: { at: number; top: number },
) => {
  const line = getLineAt(geometry, at)

  if (line === null) {
    return []
  }

  const chain = getEnclosing(file.enclosedBy, line)
  const row = geometry.rows[at] ?? -1

  const isOpenerCovered =
    (geometry.plan.openers[row] ?? false) && (geometry.tops[at] ?? 0) < top - COVERED_PX

  return isOpenerCovered ? [...chain, line] : chain
}

const isSamePrefix = (chain: number[], pinned: number[]) =>
  pinned.every((line, depth) => chain[depth] === line)

const getSlot = (depth: number) => Math.min(depth, SCOPE_MAX - 1)

const probeSlot = (
  geometry: Geometry,
  file: ScopeFile,
  { top, depth }: { top: number; depth: number },
) => {
  const slotTop = top + getSlot(depth) * geometry.lineHeight
  const at = getRowAt(geometry.bottoms.length, (row) => geometry.bottoms[row] ?? 0, slotTop)

  return { at, slotTop, chain: getChainAt(geometry, file, { at, top: slotTop }) }
}

/** A scope's first row went up past the slot: above the measured rows, or measured above it. */
const isScrolledPast = (geometry: Geometry, scope: number, slotTop: number) => {
  const first = geometry.plan.firstRows.get(scope)

  if (first === undefined) {
    return false
  }

  if (first < (geometry.rows[0] ?? Infinity)) {
    return true
  }

  const at = geometry.rows.indexOf(first)

  return at !== -1 && (geometry.tops[at] ?? Infinity) < slotTop - COVERED_PX
}

const pinChain = (geometry: Geometry, file: ScopeFile, top: number) => {
  const pinned: number[] = []
  let probe = 0

  for (let depth = 0; depth < DEEPEST; depth += 1) {
    const { at, slotTop, chain } = probeSlot(geometry, file, { top, depth })
    const next = chain[depth]

    if (
      next === undefined ||
      !isSamePrefix(chain, pinned) ||
      !isScrolledPast(geometry, next, slotTop)
    ) {
      break
    }

    pinned.push(next)
    probe = at
  }

  return { pinned, probe }
}

const getPush = (
  geometry: Geometry,
  file: ScopeFile,
  { scope, from, bottom }: { scope: number; from: number; bottom: number },
) => {
  for (let at = from; at < geometry.tops.length && (geometry.tops[at] ?? 0) < bottom; at += 1) {
    const line = getLineAt(geometry, at)

    if (line !== null && !isWithin(file.enclosedBy, line, scope)) {
      return Math.min(0, (geometry.tops[at] ?? 0) - bottom)
    }
  }

  return 0
}

const getStack = (geometry: Geometry, file: ScopeFile, top: number): Stack => {
  if (file.enclosedBy.length === 0 || geometry.lineHeight === 0) {
    return NO_STACK
  }

  const { pinned, probe } = pinChain(geometry, file, top)
  const last = pinned.at(-1)

  if (last === undefined) {
    return NO_STACK
  }

  const lines = toScopeLines(pinned, SCOPE_MAX)
  const height = lines.length * geometry.lineHeight
  const push = getPush(geometry, file, { scope: last, from: probe, bottom: top + height })

  return { lines, push, height }
}

const getStackTop = (container: HTMLElement, grid: HTMLElement) =>
  getHeadBottom(container) - grid.getBoundingClientRect().top

const toKey = (lines: ScopeLine[]) =>
  lines.map((line) => `${String(line.line)}${line.isElided ? '+' : ''}`).join(',')

const sameLines = (left: ScopeLine[], right: ScopeLine[]) => toKey(left) === toKey(right)

const getPinnedHeight = (
  container: HTMLElement,
  { file, row }: { file: ScopeFile; row: HTMLElement },
) => {
  const index = getRowIndex(row)
  const plan = getPlan(file)
  const line = plan.lines[index] ?? null

  if (!getReviewPrefs().isScoped || file.enclosedBy.length === 0 || line === null) {
    return 0
  }

  const chain = getEnclosing(file.enclosedBy, line).filter(
    (scope) => (plan.firstRows.get(scope) ?? Infinity) < index,
  )

  const chunk = row.closest<HTMLElement>(`.${CHUNK}`)

  return (
    toScopeLines(chain, SCOPE_MAX).length *
    getLineHeight(container, chunk === null ? [row] : getRowsIn([chunk]))
  )
}

const placeRow = (container: HTMLElement, file: ScopeFile, index: number) => {
  const row = container.querySelector<HTMLElement>(`[data-review-row="${String(index)}"]`)

  if (row !== null) {
    container.scrollTop += Math.floor(
      row.getBoundingClientRect().top -
        getHeadBottom(container) -
        getPinnedHeight(container, { file, row }),
    )
  }
}

export { getStack, getStackTop, isCovering, measureGeometry, NO_STACK, placeRow, sameLines }

export type { Geometry, Stack }
export type { ScopeFile } from './scope-plan'
