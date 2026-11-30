/** A phone's screens, as `getPhoneView` in the review's state names them. */
type PhoneView = 'files' | 'diff' | 'panel'

/** The pane each phone screen shows, by its data attribute (`data-review-<pane>`). */
const PANES: Record<PhoneView, string> = { files: 'rail', diff: 'diff', panel: 'panel' }

/** The pane on screen for a phone view, inside the review's `[data-phone-view]` box. */
const findPane = (box: Element, view: PhoneView) =>
  box.querySelector<HTMLElement>(`:scope > [data-review-${PANES[view]}]`)

const isPhoneView = (value: string | null): value is PhoneView =>
  value !== null && Object.hasOwn(PANES, value)

/**
 * Tapping a screen's title scrolls what it shows back to the top, as tapping iOS's status bar
 * does for a page. The review scrolls inside its panes, which the status bar never reaches.
 */
const scrollShownToTop = () => {
  const box = document.querySelector<HTMLElement>('[data-phone-view]')
  const view = box?.dataset['phoneView'] ?? null

  if (box === null || !isPhoneView(view)) {
    return
  }

  const pane = findPane(box, view)
  const isCalm = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches

  for (const one of pane === null ? [] : [pane, ...pane.querySelectorAll<HTMLElement>('*')]) {
    if (one.scrollTop > 0) {
      one.scrollTo({ top: 0, behavior: isCalm ? 'auto' : 'smooth' })
    }
  }
}

export { findPane, scrollShownToTop }
