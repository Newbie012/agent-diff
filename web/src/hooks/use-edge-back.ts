import { useCallback } from 'react'

import { useLatest } from '@/hooks/use-latest'
import { tapHaptic } from '@/lib/haptic'
import { findPane } from '@/lib/phone-panes'

type PhoneView = Parameters<typeof findPane>[1]

/** A touch this close to the left edge, in px, can start going back. */
const EDGE_PX = 24
/** Movement before the touch picks a direction, so a tap stays a tap. */
const SLOP = 8
/** Going back finishes past this share of the width, or on a flick. */
const DONE_SHARE = 0.35
const FLICK_SPEED = 0.35
/** How far the screen underneath starts off to the left, as iOS's parallax. */
const UNDER_SHIFT = 28
const UNDER_DIM = 0.6
const PERCENT = 100
const SETTLE_MS = 260
const SETTLE = `translate ${String(SETTLE_MS)}ms var(--e-drawer), opacity ${String(SETTLE_MS)}ms var(--e-drawer)`
/** Long enough that the screens' own slide-in, which the swipe has already shown, has ended. */
const QUIET_MS = 420

interface Back {
  /** The screen on show, and the one going back reveals. */
  getViews: () => { shown: PhoneView; back: PhoneView } | null
  onBack: () => void
}

interface Drag {
  box: HTMLElement
  back: Back
  phase: 'idle' | 'maybe' | 'drag'
  left: number
  top: number
  at: number
  shown: HTMLElement | null
  under: HTMLElement | null
}

/** A home-screen web app has no Safari around it, so no back swipe of its own. */
const isStandalone = () =>
  globalThis.matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true)

const isPhone = () => globalThis.matchMedia('(max-width: 767px)').matches

const place = (drag: Drag, moved: number) => {
  const { shown, under } = drag

  if (shown === null || under === null) {
    return
  }

  const share = Math.min(1, Math.max(0, moved / shown.offsetWidth))

  shown.style.translate = `${String(share * PERCENT)}% 0`
  under.style.translate = `${String((share - 1) * UNDER_SHIFT)}% 0`
  under.style.opacity = String(UNDER_DIM + (1 - UNDER_DIM) * share)
}

const clear = (drag: Drag) => {
  for (const one of [drag.shown, drag.under]) {
    one?.style.removeProperty('translate')
    one?.style.removeProperty('opacity')
    one?.style.removeProperty('transition')
  }

  if (drag.shown !== null) {
    delete drag.shown.dataset['backTop']
  }

  delete drag.box.dataset['backDrag']
}

/** Goes back once the screen has slid away, without the screens' slide-in playing it again. */
const finish = (drag: Drag) => {
  drag.box.dataset['swiped'] = ''
  drag.back.onBack()

  globalThis.requestAnimationFrame(() => {
    clear(drag)
  })

  globalThis.setTimeout(() => {
    delete drag.box.dataset['swiped']
  }, QUIET_MS)
}

/** Lets go: back to the screen underneath, or the shown one springs back into place. */
const settle = (drag: Drag, moved: number) => {
  const width = drag.shown?.offsetWidth ?? 0
  const speed = moved / Math.max(1, Date.now() - drag.at)
  const isDone = moved > width * DONE_SHARE || speed > FLICK_SPEED

  for (const one of [drag.shown, drag.under]) {
    one?.style.setProperty('transition', SETTLE)
  }

  place(drag, isDone ? width : 0)

  if (isDone) {
    tapHaptic()
  }

  globalThis.setTimeout(() => {
    if (isDone) {
      finish(drag)
    } else {
      clear(drag)
    }
  }, SETTLE_MS)
}

const begin = (drag: Drag) => {
  const views = drag.back.getViews()

  drag.shown = views === null ? null : findPane(drag.box, views.shown)
  drag.under = views === null ? null : findPane(drag.box, views.back)

  if (views === null || drag.shown === null || drag.under === null) {
    drag.phase = 'idle'

    return
  }

  drag.box.dataset['backDrag'] = views.back
  drag.shown.dataset['backTop'] = ''
  drag.phase = 'drag'
}

const canStart = (event: TouchEvent, back: Back) => {
  const [touch] = event.touches

  return (
    event.touches.length === 1 &&
    touch !== undefined &&
    touch.clientX <= EDGE_PX &&
    isPhone() &&
    isStandalone() &&
    back.getViews() !== null
  )
}

const getHandlers = (box: HTMLElement, back: Back) => {
  const drag: Drag = {
    box,
    back,
    phase: 'idle',
    left: 0,
    top: 0,
    at: 0,
    shown: null,
    under: null,
  }

  return {
    handleStart: (event: TouchEvent) => {
      const [touch] = event.touches

      drag.phase = canStart(event, back) ? 'maybe' : 'idle'
      drag.left = touch?.clientX ?? 0
      drag.top = touch?.clientY ?? 0
      drag.at = Date.now()
    },
    handleMove: (event: TouchEvent) => {
      const [touch] = event.touches
      const across = (touch?.clientX ?? drag.left) - drag.left
      const down = Math.abs((touch?.clientY ?? drag.top) - drag.top)

      if (drag.phase === 'maybe' && Math.max(across, down) > SLOP) {
        if (across > down) {
          begin(drag)
        } else {
          drag.phase = 'idle'
        }
      }

      if (drag.phase === 'drag') {
        event.preventDefault()
        place(drag, across)
      }
    },
    handleEnd: (event: TouchEvent) => {
      const [touch] = event.changedTouches

      if (drag.phase === 'drag') {
        settle(drag, (touch?.clientX ?? drag.left) - drag.left)
      }

      drag.phase = 'idle'
    },
  }
}

/**
 * In the home-screen app, a swipe from the left edge goes back a screen as iOS's own apps do: the
 * shown screen follows the finger and the one underneath slides in behind it; past a third of the
 * width, or on a flick, it goes back, else it springs into place. In Safari the edge is left to
 * Safari's own swipe. Returns the cleanup.
 */
const attachEdgeBack = (box: HTMLElement, back: Back) => {
  const { handleStart, handleMove, handleEnd } = getHandlers(box, back)

  box.addEventListener('touchstart', handleStart, { passive: true })
  box.addEventListener('touchmove', handleMove, { passive: false })
  box.addEventListener('touchend', handleEnd)
  box.addEventListener('touchcancel', handleEnd)

  return () => {
    box.removeEventListener('touchstart', handleStart)
    box.removeEventListener('touchmove', handleMove)
    box.removeEventListener('touchend', handleEnd)
    box.removeEventListener('touchcancel', handleEnd)
  }
}

/**
 * The edge swipe back for the review's screens box, as a ref: `views` is the screen on show and
 * the one going back reveals, or null where there is no going back.
 */
const useEdgeBack = (views: ReturnType<Back['getViews']>, onBack: () => void) => {
  const latest = useLatest({ views, onBack })

  return useCallback(
    (box: HTMLElement | null) =>
      box === null
        ? undefined
        : attachEdgeBack(box, {
            getViews: () => latest.current.views,
            onBack: () => {
              latest.current.onBack()
            },
          }),
    [latest],
  )
}

export { useEdgeBack }
