import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { useFrameScroll } from '@/hooks/use-frame-scroll'
import { useResized } from '@/hooks/use-resized'
import { useReviewPrefs } from '@/hooks/use-review-prefs'
import type { ScopeLine } from '@/lib/scope-chain'
import type { RenderedReviewFile } from '@/lib/view-types'

import { getHeadHeight, getPinned } from './diff-row-boxes'
import {
  getStack,
  getStackTop,
  isCovering,
  measureGeometry,
  NO_STACK,
  sameLines,
} from './scope-place'
import type { Geometry } from './scope-place'

interface Frame {
  container: HTMLElement
  grid: HTMLElement
  file: RenderedReviewFile
}

const setPush = (container: HTMLElement, push: number) => {
  getPinned(container).forEach((line) => {
    const transform =
      line.dataset['scopeLast'] !== undefined && push < 0 ? `translateY(${String(push)}px)` : ''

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
      const top = getStackTop(frame.container, frame.grid)

      if (
        dirty.current ||
        geometry.current?.key !== frame.file.fingerprint ||
        !isCovering(geometry.current.value, top)
      ) {
        geometry.current = {
          key: frame.file.fingerprint,
          value: measureGeometry({ container: frame.container, grid: frame.grid }, scopeFile, top),
        }

        dirty.current = false
      }

      return getStack(geometry.current.value, scopeFile, top)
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
