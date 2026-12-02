import { useRef } from 'react'

import { useChangedBeforePaint } from '@/hooks/use-changed-before-paint'
import { useFrameScroll } from '@/hooks/use-frame-scroll'
import { useResized } from '@/hooks/use-resized'
import type { RenderedRow } from '@/lib/view-types'

import { getRowIndex, getTopRow } from './diff-row-boxes'

/** How many rows, from the top one down, name the place: one line of code repeats too often. */
const NAMING_ROWS = 4

/** The row at the top of the diff, by its code and lines, and how far below the diff's top it sits. */
interface TopRow {
  index: number
  codes: string[]
  old: number | null
  new: number | null
  offset: number
}

interface Kept {
  path: string
  rows: RenderedRow[]
  isWrapped: boolean
  top: TopRow | null
}

const toCodes = (rows: RenderedRow[], index: number) =>
  rows.slice(index, index + NAMING_ROWS).map((row) => `${row.op} ${row.code}`)

const readTopRow = (container: HTMLElement, rows: RenderedRow[]): TopRow | null => {
  const row = getTopRow(container)
  const index = row === null ? -1 : getRowIndex(row)
  const found = rows[index]

  if (row === null || found === undefined) {
    return null
  }

  return {
    index,
    codes: toCodes(rows, index),
    old: found.old,
    new: found.new,
    offset: row.getBoundingClientRect().top - container.getBoundingClientRect().top,
  }
}

/** A worktree edit moves the new side's numbers, so the old side's, where a row has one, says more. */
const getDistance = (row: RenderedRow, top: TopRow) => {
  if (top.old !== null && row.old !== null) {
    return Math.abs(row.old - top.old)
  }

  return top.new !== null && row.new !== null
    ? Math.abs(row.new - top.new)
    : Number.POSITIVE_INFINITY
}

const isSameCode = (rows: RenderedRow[], index: number, codes: string[]) =>
  codes.every((code, at) => {
    const row = rows[index + at]

    return row !== undefined && `${row.op} ${row.code}` === code
  })

/** The top row in the new rows: the nearest one that reads the same, else the nearest by line. */
const findTopRow = (rows: RenderedRow[], top: TopRow) => {
  const same = rows.flatMap((_, index) => (isSameCode(rows, index, top.codes) ? [index] : []))
  const candidates = same.length > 0 ? same : rows.map((_, index) => index)

  return candidates.reduce<{ index: number; distance: number }>(
    (best, index) => {
      const row = rows[index]
      const distance = row === undefined ? Number.POSITIVE_INFINITY : getDistance(row, top)

      return distance < best.distance ? { index, distance } : best
    },
    { index: -1, distance: Number.POSITIVE_INFINITY },
  ).index
}

const putBack = (container: HTMLElement, rows: RenderedRow[], kept: Kept) => {
  if (kept.top === null) {
    return
  }

  const index = kept.rows === rows ? kept.top.index : findTopRow(rows, kept.top)
  const row = container.querySelector(`[data-review-row="${String(index)}"]`)

  if (row !== null) {
    container.scrollTop +=
      row.getBoundingClientRect().top - container.getBoundingClientRect().top - kept.top.offset
  }
}

/**
 * The row at the top of the diff stays where it is when the file's rows change under it (an
 * agent's edit, more context, a fold opened) or its lines wrap: Safari keeps no scroll anchor, and
 * rows drawn anew leave Chromium's none to keep.
 */
const useKeptTopRow = (
  container: HTMLElement | null,
  {
    grid,
    file,
    isWrapped,
  }: {
    grid: HTMLElement | null
    file: { path: string; rows: RenderedRow[] } | undefined
    isWrapped: boolean
  },
) => {
  const kept = useRef<Kept | null>(null)

  const record = () => {
    if (container !== null && file !== undefined) {
      kept.current = {
        path: file.path,
        rows: file.rows,
        isWrapped,
        top: readTopRow(container, file.rows),
      }
    }
  }

  useFrameScroll(container, record)
  useResized(grid, record)

  useChangedBeforePaint([container, file, isWrapped], () => {
    const was = kept.current

    if (
      container !== null &&
      file !== undefined &&
      was !== null &&
      was.path === file.path &&
      (was.rows !== file.rows || was.isWrapped !== isWrapped)
    ) {
      putBack(container, file.rows, was)
    }
  })
}

export { useKeptTopRow }
