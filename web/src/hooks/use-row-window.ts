import { useCallback, useLayoutEffect, useRef, useState } from 'react'

import { getBottomPadding } from './use-keep-in-view'

/** Rows drawn past each edge of the view, so a scroll shows rows before the next render. */
const OVERSCAN = 30

/** Rows drawn before the list has been measured. */
const FIRST_ROWS = 80

interface Seen {
  first: number
  count: number
}

interface RowWindow {
  total: number
  /** A row's height in rem: every row of the list has it. */
  rowRem: number
  activeKey: string
  activeIndex: number
  /** Room the active row is given at the top of the view, in rem, when it scrolls up into it. */
  activeInset?: number
  /** How much of the top of the view, in px, rows pinned over the list cover right now. */
  getCovered?: (container: HTMLElement) => number
  /**
   * Whether the list is on screen. A phone lays a hidden list out under another screen, at another
   * size, so the active row is kept in view once the list shows again.
   */
  isShown?: boolean
}

const getRowPx = (rowRem: number) =>
  rowRem * Number(getComputedStyle(document.documentElement).fontSize.replace('px', ''))

const getListTop = (container: HTMLElement, list: Element) =>
  list.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop

const scrollNearest = (
  container: HTMLElement,
  { top, height, inset, covered }: { top: number; height: number; inset: number; covered: number },
) => {
  if (top < container.scrollTop + covered) {
    container.scrollTop = top - inset

    return
  }

  const bottom = container.clientHeight - getBottomPadding(container)

  if (top + height > container.scrollTop + bottom) {
    container.scrollTop = top + height - bottom
  }
}

/**
 * Which rows of a long list of equal rows (a `ul` in the container) to draw: the ones in view and a few past each edge. The
 * list keeps its full height through the padding `before` and `after` stand for, so the scrollbar
 * and a remembered scroll are those of the whole list. The active row is kept in view by its
 * index, as it may not be drawn.
 */
export const useRowWindow = ({
  total,
  rowRem,
  activeKey,
  activeIndex,
  activeInset = 0,
  getCovered,
  isShown = true,
}: RowWindow) => {
  const containerRef = useRef<HTMLElement>(null)
  const [seen, setSeen] = useState<Seen | null>(null)
  const placed = useRef<string | null>(null)

  const measure = useCallback(() => {
    const container = containerRef.current

    if (container === null) {
      return
    }

    const rowPx = getRowPx(rowRem)
    const first = Math.floor(container.scrollTop / rowPx)
    const count = Math.ceil(container.clientHeight / rowPx) + 1

    setSeen((was) => (was?.first === first && was.count === count ? was : { first, count }))
  }, [rowRem])

  useLayoutEffect(() => {
    const container = containerRef.current

    if (container === null) {
      return undefined
    }

    const resized = new ResizeObserver(measure)

    resized.observe(container)
    measure()

    return () => {
      resized.disconnect()
    }
  }, [measure])

  useLayoutEffect(() => {
    const container = containerRef.current
    // The list is the `ul`, not the first child: layers pinned over it may come first.
    const list = container?.querySelector(':scope > ul')

    if (!container || !list || !isShown || activeIndex < 0 || placed.current === activeKey) {
      return
    }

    const rowPx = getRowPx(rowRem)

    placed.current = activeKey

    scrollNearest(container, {
      top: getListTop(container, list) + activeIndex * rowPx,
      height: rowPx,
      inset: (activeInset / rowRem) * rowPx,
      covered: getCovered?.(container) ?? 0,
    })

    measure()
  }, [activeKey, activeIndex, activeInset, getCovered, isShown, rowRem, measure])

  const start = seen === null ? 0 : Math.max(0, seen.first - OVERSCAN)

  const end =
    seen === null
      ? Math.min(total, FIRST_ROWS)
      : Math.min(total, seen.first + seen.count + OVERSCAN)

  return {
    containerRef,
    start: Math.min(start, end),
    end,
    before: `${String(Math.min(start, end) * rowRem)}rem`,
    after: `${String((total - end) * rowRem)}rem`,
    onScroll: measure,
  }
}
