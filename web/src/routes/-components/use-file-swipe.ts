import { useRef } from 'react'
import type { TouchEvent } from 'react'

/** How far a finger moves sideways, in px, for a swipe to change file. */
const SWIPE_PX = 80
/** A swipe slower than this is a drag through the code, not a gesture. */
const SWIPE_MS = 600
/** A swipe moves at least this many times further sideways than up or down. */
const SIDEWAYS = 2
/** Safari takes a swipe from the screen's edge as back or forward: the review leaves it alone. */
const EDGE_PX = 24

interface Start {
  left: number
  top: number
  at: number
  /** The code's horizontal scroll when the finger came down: a swipe only acts at its edge. */
  isAtStart: boolean
  isAtEnd: boolean
}

const findScroller = (target: EventTarget) =>
  target instanceof Element ? target.closest<HTMLElement>('[data-code-scroll]') : null

const getStart = (event: TouchEvent): Start | null => {
  const { 0: touch } = event.touches

  if (event.touches.length !== 1 || touch === undefined) {
    return null
  }

  if (touch.clientX < EDGE_PX || touch.clientX > window.innerWidth - EDGE_PX) {
    return null
  }

  const scroller = findScroller(event.target)
  const scrolled = scroller?.scrollLeft ?? 0
  const room = scroller === null ? 0 : scroller.scrollWidth - scroller.clientWidth

  return {
    left: touch.clientX,
    top: touch.clientY,
    at: event.timeStamp,
    isAtStart: scrolled <= 1,
    isAtEnd: scrolled >= room - 1,
  }
}

/** The file a finished swipe moves to: 1 for the next, -1 for the previous, null for none. */
const getStep = (began: Start, event: TouchEvent): 1 | -1 | null => {
  const { 0: touch } = event.changedTouches

  if (touch === undefined || event.timeStamp - began.at > SWIPE_MS) {
    return null
  }

  const across = touch.clientX - began.left
  const down = touch.clientY - began.top

  if (Math.abs(across) < SWIPE_PX || Math.abs(across) < SIDEWAYS * Math.abs(down)) {
    return null
  }

  if (across < 0) {
    return began.isAtEnd ? 1 : null
  }

  return began.isAtStart ? -1 : null
}

/**
 * A quick sideways swipe on the diff moves to the next file (to the left) or the previous one (to
 * the right), as a phone's pages do. It never fights the code's own sideways scroll: it acts only
 * when the code is already scrolled to the side the finger moves away from, or is wrapped.
 */
const useFileSwipe = (onStep: (offset: 1 | -1) => void) => {
  const start = useRef<Start | null>(null)

  return {
    handleTouchStart: (event: TouchEvent) => {
      start.current = getStart(event)
    },
    handleTouchEnd: (event: TouchEvent) => {
      const began = start.current

      start.current = null

      const step = began === null ? null : getStep(began, event)

      if (step !== null) {
        onStep(step)
      }
    },
  }
}

export { useFileSwipe }
