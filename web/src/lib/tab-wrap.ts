const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

const getTabbable = (box: HTMLElement) =>
  [...box.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (one) =>
      one.tabIndex >= 0 &&
      one.closest('[inert]') === null &&
      one.checkVisibility({ visibilityProperty: true }),
  )

/** Where Tab goes from the focused control when it would leave the box, else null. */
const getWrapTarget = (box: HTMLElement, isBack: boolean) => {
  const all = getTabbable(box)
  const [first] = all
  const last = all.at(-1)
  const active = document.activeElement

  if (first === undefined || last === undefined) {
    return null
  }

  if (isBack) {
    return active === first || active === box ? last : null
  }

  return active === last ? first : null
}

/**
 * Tab past a dialog's last control comes back to its first, and shift-Tab past the first goes to
 * its last, in the same keypress: Base UI's own guards move the focus a frame later, so a quick Tab
 * reached the page behind first. Returns the cleanup.
 */
const attachTabWrap = (box: HTMLElement) => {
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || event.defaultPrevented || event.altKey || event.metaKey) {
      return
    }

    const target = getWrapTarget(box, event.shiftKey)

    if (target !== null) {
      event.preventDefault()
      target.focus()
    }
  }

  box.addEventListener('keydown', handleKeyDown)

  return () => {
    box.removeEventListener('keydown', handleKeyDown)
  }
}

export { attachTabWrap }
