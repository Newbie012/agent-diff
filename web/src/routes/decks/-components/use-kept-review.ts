import { useRef, useState } from 'react'
import type { RefObject } from 'react'

import { isPhone } from '@/hooks/use-is-phone'
import { useMounted } from '@/hooks/use-mounted'
import { usePageHide } from '@/hooks/use-page-hide'
import { uncover } from '@/lib/restore-cover'
import { getKeptKey, readKept, writeKept } from '@/lib/review-keep-store'
import type { KeptAddress, KeptScroll } from '@/lib/review-keep-store'
import type { RenderedReviewFile, ReviewOutline } from '@/lib/view-types'

import { holdPlace, measureDiff, restoreKept, toKept } from './review-keep'
import type { Restored } from './review-keep'
import { revealSelected } from './review-reveal'
import { getInitialState } from './review-state'
import type { ReviewState } from './review-state'

interface Pending {
  path: string
  scroll: KeptScroll | null
  rail: number
}

interface Timer {
  id: ReturnType<typeof setTimeout>
  measure: () => void
}

const SCROLL_MS = 250
const DIFF = '[data-review-diff]'
const RAIL = '[data-review-rail]'

const placeRail = (container: HTMLElement, rail: number) => {
  const found = container.closest('section')?.querySelector(RAIL)

  if (found !== null && found !== undefined) {
    found.scrollTop = rail
  }
}

const useKeptWriter = (key: string, head: string, kept: RefObject<Restored>) => {
  const timer = useRef<Timer | null>(null)

  const save = () => {
    const { state, ...rest } = kept.current

    writeKept(key, toKept(state, { ...rest, head }))
  }

  const flush = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current.id)
      timer.current.measure()
      timer.current = null
    }

    save()
  }

  const later = (measure: () => void) => {
    if (timer.current !== null) {
      timer.current.measure = measure

      return
    }

    timer.current = {
      measure,
      id: setTimeout(() => {
        timer.current?.measure()
        timer.current = null
        save()
      }, SCROLL_MS),
    }
  }

  return { save, flush, later }
}

/** A phone's narrow screen reads long lines better wrapped than scrolled sideways. */
const wrapOnPhone = (kept: RefObject<Restored>, setState: (next: ReviewState) => void) => {
  if (isPhone()) {
    kept.current.state = { ...kept.current.state, isWrapped: true }
    setState(kept.current.state)
  }
}

const useKeptReview = (address: KeptAddress, outline: ReviewOutline) => {
  const [state, setState] = useState(() => getInitialState(outline))
  const [isZoomed, setIsZoomed] = useState(false)
  const kept = useRef<Restored>({ state, isZoomed: false, scroll: null, rail: 0 })
  const pending = useRef<Pending | null>(null)
  const writer = useKeptWriter(getKeptKey(address), outline.head.sha, kept)

  useMounted(
    () => {
      const found = readKept(getKeptKey(address))

      if (found === null) {
        wrapOnPhone(kept, setState)
        uncover()

        return
      }

      const restored = restoreKept(found, outline)

      pending.current = {
        path: restored.state.selected,
        scroll: restored.scroll,
        rail: restored.rail,
      }

      kept.current = restored
      setState(restored.state)
      setIsZoomed(restored.isZoomed)
    },
    () => {
      kept.current.isZoomed = false
      writer.flush()
    },
  )

  usePageHide(writer.flush)

  return {
    state,
    isZoomed,
    setState: (asked: ReviewState) => {
      const next = revealSelected(kept.current.state, asked, outline.layers)

      pending.current = null
      uncover()
      kept.current.state = next
      setState(next)
      writer.save()
    },
    setIsZoomed: (next: boolean) => {
      kept.current.isZoomed = next
      setIsZoomed(next)
      writer.save()
    },
    handleScroll: (section: HTMLElement, file: RenderedReviewFile | null) => {
      writer.later(() => {
        const diff = section.querySelector<HTMLElement>(DIFF)

        kept.current.rail = section.querySelector(RAIL)?.scrollTop ?? 0

        kept.current.scroll =
          diff === null || file === null ? kept.current.scroll : measureDiff(diff, file)
      })
    },
    handleDiffShown: (container: HTMLElement, file: RenderedReviewFile) => {
      const waiting = pending.current

      if (waiting?.path !== file.path) {
        return
      }

      pending.current = null

      if (waiting.scroll !== null) {
        holdPlace(container, { scroll: waiting.scroll, file })
      }

      placeRail(container, waiting.rail)
      uncover()
    },
  }
}

export { useKeptReview }
