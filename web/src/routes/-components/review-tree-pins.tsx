import { ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useFrameScroll } from '@/hooks/use-frame-scroll'
import { useIsPhone } from '@/hooks/use-is-phone'
import { SIZES, useAppearance } from '@/lib/appearance'
import type { TreeRow } from '@/lib/review-tree'
import { cn } from '@/lib/utils'

/**
 * A tree row's height in rem (`h-6`, `h-11` on a phone, for a finger): the tree draws only the
 * rows in view, placed by this height, and pins its folders at it.
 */
const ROW_REM = 1.5
const PHONE_ROW_REM = 2.75

const useTreeRowRem = () => {
  const density = Number(useAppearance()['density'] ?? SIZES.density.start)

  return ((useIsPhone() ? PHONE_ROW_REM : ROW_REM) * density) / SIZES.density.start
}

/** Folders pinned at most: past this the deepest ones scroll away as plain rows. */
const MAX_PINS = 5

interface TreeShape {
  /** The folder row each row sits in, -1 at the top level. */
  parent: number[]
  /** The last row inside each row: itself for a file or a closed folder. */
  end: number[]
}

/** Rows come in tree order, each folder followed by what it holds, one level deeper. */
const getTreeShape = (rows: readonly TreeRow[]): TreeShape => {
  const parent: number[] = []
  const end: number[] = []
  const open: { index: number; depth: number }[] = []

  rows.forEach((row, index) => {
    for (let top = open.at(-1); top !== undefined && top.depth >= row.depth; top = open.at(-1)) {
      end[top.index] = index - 1
      open.pop()
    }

    parent[index] = open.at(-1)?.index ?? -1
    end[index] = index
    open.push({ index, depth: row.depth })
  })

  for (const { index } of open) {
    end[index] = rows.length - 1
  }

  return { parent, end }
}

/** The open folders around a row, outermost first, and the row itself when it is one. */
const getChain = ({ parent, end }: TreeShape, index: number) => {
  const chain: number[] = []

  const start = (end[index] ?? index) > index ? index : (parent[index] ?? -1)

  for (let at = start; at >= 0; at = parent[at] ?? -1) {
    chain.unshift(at)
  }

  return chain
}

interface Pins {
  rows: number[]
  /** How far the innermost pinned folder has slid up under the one above it, in px. */
  push: number
}

const NO_PINS: Pins = { rows: [], push: 0 }

const getRowPx = (rowRem: number) =>
  rowRem * Number(getComputedStyle(document.documentElement).fontSize.replace('px', ''))

/** Where the list starts in the tree's scroll, past its padding and the pins' own slot. */
const getListTop = (container: HTMLElement) => container.querySelector('ul')?.offsetTop ?? 0

/**
 * Slot by slot, as VS Code's sticky tree does: slot k holds the k-th folder around the row under
 * that slot's top edge, and a folder joins once its own row has slid under its slot.
 */
const stackPins = (shape: TreeShape, scrolled: number, rowPx: number) => {
  const pins: number[] = []

  for (let slot = 0; slot < MAX_PINS; slot += 1) {
    const under = Math.floor((scrolled + slot * rowPx) / rowPx)
    const chain = under < 0 || under >= shape.parent.length ? [] : getChain(shape, under)

    const pin = chain[slot]

    if (pin === undefined || (slot > 0 && chain[slot - 1] !== pins[slot - 1])) {
      return pins
    }

    pins.push(pin)
  }

  return pins
}

/**
 * When the innermost pinned folder's last row reaches the bottom of the stack, that folder slides
 * up under the one above it, just ahead of the row: the folder a pin names always holds the first
 * row that shows under the pins.
 */
const findPins = (container: HTMLElement, shape: TreeShape, rowRem: number): Pins => {
  const rowPx = getRowPx(rowRem)
  const scrolled = container.scrollTop - getListTop(container)
  const pins = stackPins(shape, scrolled, rowPx)
  const last = pins.at(-1)

  if (last === undefined) {
    return NO_PINS
  }

  const lastTop = (shape.end[last] ?? last) * rowPx - scrolled

  return { rows: pins, push: Math.max(0, pins.length * rowPx - lastTop) }
}

/** How far down the view the pinned folders reach, in px, as they are drawn now. */
const getPinnedPx = (container: HTMLElement) => {
  const { top } = container.getBoundingClientRect()

  return Math.max(
    0,
    ...[...container.querySelectorAll('[data-tree-pin]')].map(
      (pin) => pin.getBoundingClientRect().bottom - top,
    ),
  )
}

const isSame = (left: Pins, right: Pins) =>
  left.push === right.push &&
  left.rows.length === right.rows.length &&
  left.rows.every((row, index) => row === right.rows[index])

/**
 * The folders the top of the file tree sits in, pinned over it as the diff pins its scope. They
 * take no room: the rows scroll under them. Clicking one scrolls the tree to that folder.
 */
const TreePins = ({
  container,
  rows,
  rowRem,
}: {
  container: HTMLElement | null
  rows: readonly TreeRow[]
  rowRem: number
}) => {
  const shape = useMemo(() => getTreeShape(rows), [rows])
  const [pins, setPins] = useState(NO_PINS)

  useFrameScroll(container, () => {
    const next = container === null ? NO_PINS : findPins(container, shape, rowRem)

    setPins((was) => (isSame(was, next) ? was : next))
  })

  if (pins.rows.length === 0 || container === null) {
    return null
  }

  return (
    // `-top-1` undoes the rail's `py-1`: sticky stops at the padding, the slots start at the edge.
    <div className='sticky -top-1 z-3 h-0'>
      {pins.rows.map((index, slot) => {
        const row = rows[index]

        if (row === undefined) {
          return null
        }

        const isLast = slot === pins.rows.length - 1

        return (
          <button
            className='absolute inset-x-0 flex h-6 min-w-0 items-center gap-1.5 review-indent py-0.5 pe-2 text-start font-mono text-xs/5 text-subtle tree-pin hover:text-foreground max-md:h-11 max-md:text-sm'
            data-tree-pin
            data-tree-pin-last={isLast ? '' : undefined}
            key={row.key}
            onClick={() => {
              container.scrollTop = getListTop(container) + (index - slot) * getRowPx(rowRem)
            }}
            ref={(node) => {
              node?.style.setProperty('--depth', String(row.depth))
              node?.style.setProperty('top', `${String(slot * rowRem)}rem`)
              node?.style.setProperty('z-index', String(MAX_PINS - slot))

              node?.style.setProperty(
                'transform',
                isLast && pins.push > 0 ? `translateY(${String(-pins.push)}px)` : '',
              )
            }}
            tabIndex={-1}
            title={`Scroll to ${row.label}`}
            type='button'
          >
            <span aria-hidden className='inline-flex w-3.5 shrink-0 justify-center'>
              <ChevronRight className='size-3 rotate-90' />
            </span>
            <span
              className={cn(
                'min-w-0 flex-1 truncate',
                row.key.startsWith('layer:') && 'font-sans font-medium text-muted-foreground',
              )}
            >
              {row.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export { MAX_PINS, TreePins, getPinnedPx, useTreeRowRem }
