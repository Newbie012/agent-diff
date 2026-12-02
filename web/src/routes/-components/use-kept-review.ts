import { useRef, useState } from 'react'
import type { RefObject } from 'react'

import { isPhone } from '@/hooks/use-is-phone'
import { useMounted } from '@/hooks/use-mounted'
import { usePageHide } from '@/hooks/use-page-hide'
import { uncover } from '@/lib/restore-cover'
import { getKeptKey, readKept, writeKept } from '@/lib/review-keep-store'
import type { KeptAddress, KeptScroll } from '@/lib/review-keep-store'
import type { RenderedReviewFile, ReviewOutline } from '@/lib/view-types'

import { holdPlace, measureDiff, placeDiff, restoreKept, toKept } from './review-keep'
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
  const kept = useRef<Restored>({ state, scroll: null, rail: 0 })
  const pending = useRef<Pending | null>(null)
  // Each file's place in this visit, so moving back to a file finds it where the reader left it.
  const places = useRef(new Map<string, KeptScroll>())
  const returning = useRef<KeptScroll | null>(null)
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
    },
    () => {
      writer.flush()
    },
  )

  usePageHide(writer.flush)

  const placeReturn = (container: HTMLElement, file: RenderedReviewFile) => {
    const back = returning.current

    if (back?.path === file.path) {
      returning.current = null
      placeDiff(container, { scroll: back, file })
    }
  }

  return {
    state,
    setState: (asked: ReviewState) => {
      if (asked.selected !== kept.current.state.selected) {
        writer.flush()
        returning.current = places.current.get(asked.selected) ?? null
      }

      const next = revealSelected(kept.current.state, asked, outline.layers)

      pending.current = null
      uncover()
      kept.current.state = next
      setState(next)
      writer.save()
    },
    handleScroll: (section: HTMLElement, file: RenderedReviewFile | null) => {
      writer.later(() => {
        const diff = section.querySelector<HTMLElement>(DIFF)

        kept.current.rail = section.querySelector(RAIL)?.scrollTop ?? 0

        if (diff !== null && file !== null) {
          kept.current.scroll = measureDiff(diff, file)
          places.current.set(file.path, kept.current.scroll)
        }
      })
    },
    handleDiffShown: (container: HTMLElement, file: RenderedReviewFile) => {
      placeReturn(container, file)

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
