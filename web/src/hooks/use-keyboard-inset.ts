import { useEffect } from 'react'

const noop = () => {}

/** The box being typed in, its whole form, when it is inside `within`. */
const getTyping = (within: HTMLElement | undefined) => {
  const field = document.activeElement

  return within !== undefined && field instanceof HTMLTextAreaElement && within.contains(field)
    ? (field.closest('form') ?? field)
    : null
}

/**
 * Keeps `--kb` on the page at the height the on-screen keyboard (and Safari's bar above it) covers
 * at the bottom of the window, read from the visual viewport, so a box fixed to the bottom can sit
 * just above the keyboard. A box being typed in inside `within`, which the keyboard just made
 * shorter, is scrolled back into view. Returns what stops it.
 */
const attachKeyboardInset = (within?: HTMLElement) => {
  const view = globalThis.visualViewport

  if (view === null) {
    return noop
  }

  const root = document.documentElement

  const place = () => {
    const covered = Math.max(0, window.innerHeight - view.height - view.offsetTop)

    root.style.setProperty('--kb', `${String(covered)}px`)
    getTyping(within)?.scrollIntoView({ block: 'nearest' })
  }

  place()
  view.addEventListener('resize', place)
  view.addEventListener('scroll', place)

  return () => {
    view.removeEventListener('resize', place)
    view.removeEventListener('scroll', place)
    root.style.removeProperty('--kb')
  }
}

/** While mounted and on, keeps `--kb` on the page (`attachKeyboardInset`). */
const useKeyboardInset = (isOn: boolean) => {
  useEffect(() => (isOn ? attachKeyboardInset() : noop), [isOn])
}

export { attachKeyboardInset, useKeyboardInset }
