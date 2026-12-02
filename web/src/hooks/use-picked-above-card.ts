import { useEffect } from 'react'

const noop = () => {}

const GAP = 8

/** Where the card's top is, or is going: the keyboard moves it with a transition. */
const getCardTop = (card: HTMLElement) => {
  const view = globalThis.visualViewport
  const now = card.getBoundingClientRect().top

  return view === null ? now : Math.min(now, view.offsetTop + view.height - GAP - card.offsetHeight)
}

/**
 * While a phone's comment card floats over the diff, keeps the picked lines in the gap above it.
 * The diff gets room under its last row as tall as the card and the keyboard, so a line near the
 * end of a file can rise above them, and whenever the keyboard or the card changes height the last
 * picked line is scrolled up to just above the card. A scroll by the reader is left alone.
 */
const usePickedAboveCard = (card: HTMLElement | null) => {
  useEffect(() => {
    const diff = document.querySelector<HTMLElement>('[data-review-diff]')
    const view = globalThis.visualViewport

    if (card === null || diff === null) {
      return noop
    }

    const place = () => {
      const top = getCardTop(card)

      diff.style.paddingBottom = `${String(Math.max(0, window.innerHeight - top))}px`

      const last = [...diff.querySelectorAll('[data-selected="true"]')].at(-1)
      const over = last === undefined ? 0 : last.getBoundingClientRect().bottom - (top - GAP)

      if (over > 0) {
        diff.scrollTop += over
      }
    }

    const observer = new ResizeObserver(place)

    observer.observe(card)
    card.addEventListener('transitionend', place)
    view?.addEventListener('resize', place)

    return () => {
      observer.disconnect()
      card.removeEventListener('transitionend', place)
      view?.removeEventListener('resize', place)
      diff.style.removeProperty('padding-bottom')
    }
  }, [card])
}

export { usePickedAboveCard }
