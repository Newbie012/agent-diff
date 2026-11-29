import { useRef, useState } from 'react'

import { useTouchedAt } from '@/hooks/use-touched-at'

/** How far a list must scroll one way before the bar follows, so a jitter never moves it. */
const SCROLL_SLACK = 6
/** Near the top of a list the bar always shows. */
const TOP_ZONE = 24

/** A scroll this soon after a touch or the wheel is the reader's; any other is the page's own. */
const USER_MS = 800

/**
 * Hides the bar while the reader scrolls down a list, and shows it when they scroll back up. The
 * page scrolls lists itself too, to keep the cursor in view or bring a place back; those never
 * move the bar.
 */
const useBarOnScroll = (view: string) => {
  const [isHidden, setIsHidden] = useState(false)
  const [seenView, setSeenView] = useState(view)

  const tops = useRef(new WeakMap<EventTarget, number>())
  const touchedAt = useTouchedAt()

  // A new screen starts with the bar in view: it may be too short to scroll the bar back.
  if (view !== seenView) {
    setSeenView(view)
    setIsHidden(false)
  }

  const handleScroll = (target: EventTarget) => {
    if (!(target instanceof HTMLElement)) {
      return
    }

    const top = target.scrollTop
    const delta = top - (tops.current.get(target) ?? top)

    tops.current.set(target, top)

    if (Date.now() - touchedAt.current > USER_MS) {
      return
    }

    if (top < TOP_ZONE || delta < -SCROLL_SLACK) {
      setIsHidden(false)
    } else if (delta > SCROLL_SLACK) {
      setIsHidden(true)
    }
  }

  return { isHidden, handleScroll }
}

const getNextUnreviewed = (
  paths: readonly string[],
  selected: string,
  isRead: (path: string) => boolean,
) => {
  const at = paths.indexOf(selected)
  const after = [...paths.slice(at + 1), ...paths.slice(0, Math.max(0, at))]

  return after.find((path) => !isRead(path)) ?? null
}

/**
 * Puts the tab bar's sliding pill under the tab shown (`tab-pill` in index.css). It takes what is
 * shown, so the ref changes with it and the pill moves whenever the tab does.
 */
const placePill = (_shown: unknown) => (node: HTMLElement | null) => {
  const current = node?.querySelector<HTMLElement>('[aria-current="page"]')

  if (node !== null && current !== null && current !== undefined) {
    node.style.setProperty('--pill-x', `${String(current.offsetLeft)}px`)
    node.style.setProperty('--pill-w', `${String(current.offsetWidth)}px`)
  }
}

export { getNextUnreviewed, placePill, useBarOnScroll }
