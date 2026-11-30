import { getReviewPrefs } from '@/lib/review-prefs-store'
import {
  getEnclosing,
  getNewLineAt,
  getOpeners,
  getScopesOf,
  isWithin,
  SCOPE_MAX,
  toScopeLines,
} from '@/lib/scope-chain'
import type { ScopeLine } from '@/lib/scope-chain'
import type { RenderedRow } from '@/lib/view-types'

const ROW = '[data-review-row]'
const HEAD = '[data-review-head]'
const PINNED = '[data-scope-line]'
const COVERED_PX = 1
const HALF = 2
const DEEPEST = 32
const SAMPLED_ROWS = 50

interface ScopeFile {
  rows: RenderedRow[]
  enclosedBy: number[]
}

interface Geometry {
  tops: number[]
  bottoms: number[]
  lines: (number | null)[]
  openers: boolean[]
  firstTops: Map<number, number>
  lineHeight: number
}

interface Stack {
  lines: ScopeLine[]
  push: number
  height: number
}

const NO_STACK: Stack = { lines: [], push: 0, height: 0 }

const getRows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>(ROW)]

const getRowIndex = (row: HTMLElement) => Number(row.dataset['reviewRow'] ?? '')

const getHeadBottom = (container: HTMLElement) => {
  const head = container.querySelector(HEAD)
  const box = (head ?? container).getBoundingClientRect()

  return head === null ? box.top : box.bottom
}

const getLineHeight = (container: HTMLElement, rows: HTMLElement[]) => {
  const pinned = container.querySelector(PINNED)

  if (pinned !== null) {
    return pinned.getBoundingClientRect().height
  }

  const heights = rows.slice(0, SAMPLED_ROWS).map((row) => row.getBoundingClientRect().height)

  return heights.length === 0 ? 0 : Math.min(...heights)
}

const getFirstTops = (file: ScopeFile, rows: HTMLElement[], tops: number[]) => {
  const openers = getOpeners(file.enclosedBy)
  const firstTops = new Map<number, number>()

  rows.forEach((row, at) => {
    const line = file.rows[getRowIndex(row)]?.new ?? null

    if (line === null) {
      return
    }

    getScopesOf(file.enclosedBy, openers, line).forEach((scope) => {
      if (!firstTops.has(scope)) {
        firstTops.set(scope, tops[at] ?? 0)
      }
    })
  })

  return firstTops
}

const measureGeometry = (
  { container, grid }: { container: HTMLElement; grid: HTMLElement },
  file: ScopeFile,
): Geometry => {
  const rows = getRows(grid)
  const origin = grid.getBoundingClientRect().top
  const openers = getOpeners(file.enclosedBy)
  const boxes = rows.map((row) => row.getBoundingClientRect())
  const tops = boxes.map((box) => box.top - origin)

  return {
    tops,
    bottoms: boxes.map((box) => box.bottom - origin),
    lines: rows.map((row) => getNewLineAt(file.rows, getRowIndex(row))),
    openers: rows.map((row) => {
      const line = file.rows[getRowIndex(row)]?.new ?? null

      return line !== null && openers.has(line)
    }),
    firstTops: getFirstTops(file, rows, tops),
    lineHeight: getLineHeight(container, rows),
  }
}

const getRowAt = (count: number, bottomOf: (row: number) => number, at: number) => {
  let low = 0
  let high = count

  while (low < high) {
    const middle = Math.floor((low + high) / HALF)
    const isBelow = bottomOf(middle) > at

    low = isBelow ? low : middle + 1
    high = isBelow ? middle : high
  }

  return low
}

const getChainAt = (
  geometry: Geometry,
  file: ScopeFile,
  { row, top }: { row: number; top: number },
) => {
  const line = geometry.lines[row] ?? null

  if (line === null) {
    return []
  }

  const chain = getEnclosing(file.enclosedBy, line)

  const isOpenerCovered =
    (geometry.openers[row] ?? false) && (geometry.tops[row] ?? 0) < top - COVERED_PX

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
  const row = getRowAt(geometry.bottoms.length, (at) => geometry.bottoms[at] ?? 0, slotTop)

  return { row, slotTop, chain: getChainAt(geometry, file, { row, top: slotTop }) }
}

const isScrolledPast = (geometry: Geometry, scope: number, slotTop: number) =>
  (geometry.firstTops.get(scope) ?? Infinity) < slotTop - COVERED_PX

const pinChain = (geometry: Geometry, file: ScopeFile, top: number) => {
  const pinned: number[] = []
  let probe = 0

  for (let depth = 0; depth < DEEPEST; depth += 1) {
    const { row, slotTop, chain } = probeSlot(geometry, file, { top, depth })
    const next = chain[depth]

    if (
      next === undefined ||
      !isSamePrefix(chain, pinned) ||
      !isScrolledPast(geometry, next, slotTop)
    ) {
      break
    }

    pinned.push(next)
    probe = row
  }

  return { pinned, probe }
}

const getPush = (
  geometry: Geometry,
  file: ScopeFile,
  { scope, from, bottom }: { scope: number; from: number; bottom: number },
) => {
  for (let row = from; row < geometry.tops.length && (geometry.tops[row] ?? 0) < bottom; row += 1) {
    const line = geometry.lines[row] ?? null

    if (line !== null && !isWithin(file.enclosedBy, line, scope)) {
      return Math.min(0, (geometry.tops[row] ?? 0) - bottom)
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

const getStackBottom = (container: HTMLElement) =>
  Math.max(
    getHeadBottom(container),
    ...[...container.querySelectorAll(PINNED)].map((line) => line.getBoundingClientRect().bottom),
  )

const getTopRow = (container: HTMLElement) => {
  const rows = getRows(container)
  const bottomOf = (row: number) => rows[row]?.getBoundingClientRect().bottom ?? 0

  return rows[getRowAt(rows.length, bottomOf, getStackBottom(container) + COVERED_PX)] ?? null
}

const toKey = (lines: ScopeLine[]) =>
  lines.map((line) => `${String(line.line)}${line.isElided ? '+' : ''}`).join(',')

const sameLines = (left: ScopeLine[], right: ScopeLine[]) => toKey(left) === toKey(right)

const getScopesAbove = (rows: HTMLElement[], file: ScopeFile, index: number) => {
  const openers = getOpeners(file.enclosedBy)

  return new Set(
    rows.flatMap((row) => {
      const line = getRowIndex(row) < index ? (file.rows[getRowIndex(row)]?.new ?? null) : null

      return line === null ? [] : getScopesOf(file.enclosedBy, openers, line)
    }),
  )
}

const getPinnedHeight = (container: HTMLElement, file: ScopeFile, index: number) => {
  const line = getNewLineAt(file.rows, index)

  if (!getReviewPrefs().isScoped || file.enclosedBy.length === 0 || line === null) {
    return 0
  }

  const rows = getRows(container)
  const above = getScopesAbove(rows, file, index)
  const chain = getEnclosing(file.enclosedBy, line).filter((scope) => above.has(scope))

  return toScopeLines(chain, SCOPE_MAX).length * getLineHeight(container, rows)
}

const placeRow = (container: HTMLElement, file: ScopeFile, index: number) => {
  const row = container.querySelector<HTMLElement>(`[data-review-row="${String(index)}"]`)

  if (row !== null) {
    container.scrollTop += Math.floor(
      row.getBoundingClientRect().top -
        getHeadBottom(container) -
        getPinnedHeight(container, file, index),
    )
  }
}

const getHeadHeight = (container: HTMLElement) =>
  container.querySelector(HEAD)?.getBoundingClientRect().height ?? 0

export {
  getHeadHeight,
  getStack,
  getStackTop,
  getTopRow,
  measureGeometry,
  NO_STACK,
  placeRow,
  sameLines,
}

export type { Geometry, ScopeFile, Stack }
