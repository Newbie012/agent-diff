import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { useFrameScroll } from '@/hooks/use-frame-scroll'
import { useResized } from '@/hooks/use-resized'
import { useReviewPrefs } from '@/hooks/use-review-prefs'
import type { ScopeLine } from '@/lib/scope-chain'
import type { RenderedReviewFile } from '@/lib/view-types'

import {
  getHeadHeight,
  getStack,
  getStackTop,
  measureGeometry,
  NO_STACK,
  sameLines,
} from './scope-place'
import type { Geometry } from './scope-place'

const PINNED = '[data-scope-line]'
const LAST = '[data-scope-last]'

interface Frame {
  container: HTMLElement
  grid: HTMLElement
  file: RenderedReviewFile
}

const setPush = (container: HTMLElement, push: number) => {
  const pinned = [...container.querySelectorAll<HTMLElement>(PINNED)]
  const last = container.querySelector(LAST)

  pinned.forEach((line) => {
    const transform = line === last && push < 0 ? `translateY(${String(push)}px)` : ''

    if (line.style.transform !== transform) {
      line.style.transform = transform
    }
  })
}

const setScrollPadding = (container: HTMLElement, height: number) => {
  const padding = `${String(Math.round(getHeadHeight(container) + height))}px`

  if (container.style.scrollPaddingTop !== padding) {
    container.style.scrollPaddingTop = padding
  }
}

const useStack = (frame: Frame | null, isScoped: boolean) => {
  const geometry = useRef<{ key: string; value: Geometry } | null>(null)
  const dirty = useRef(true)

  return {
    markDirty: () => {
      dirty.current = true
    },
    read: () => {
      if (frame === null || !isScoped) {
        return NO_STACK
      }

      const scopeFile = { rows: frame.file.rows, enclosedBy: frame.file.enclosedBy }

      if (dirty.current || geometry.current?.key !== frame.file.fingerprint) {
        geometry.current = {
          key: frame.file.fingerprint,
          value: measureGeometry({ container: frame.container, grid: frame.grid }, scopeFile),
        }

        dirty.current = false
      }

      return getStack(geometry.current.value, scopeFile, getStackTop(frame.container, frame.grid))
    },
  }
}

const useScopeLines = (
  container: HTMLElement | null,
  { grid, file }: { grid: HTMLElement | null; file: RenderedReviewFile | undefined },
) => {
  const { isScoped } = useReviewPrefs()
  const [lines, setLines] = useState<ScopeLine[]>([])
  const shown = useRef<ScopeLine[]>([])

  const frame =
    container === null || grid === null || file === undefined ? null : { container, grid, file }

  const stack = useStack(frame, isScoped)

  const schedule = useFrameScroll(container, () => {
    if (container === null) {
      return
    }

    const next = stack.read()

    if (!sameLines(next.lines, shown.current)) {
      shown.current = next.lines

      flushSync(() => {
        setLines(next.lines)
      })
    }

    setPush(container, next.push)
    setScrollPadding(container, next.height)
  })

  useResized(grid, () => {
    stack.markDirty()
    schedule()
  })

  return lines
}

export { useScopeLines }
