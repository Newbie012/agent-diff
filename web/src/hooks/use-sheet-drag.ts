/** A pull this far, as a share of the sheet's height, closes it. */
const CLOSE_SHARE = 0.25
/** A flick faster than this (px per ms) closes it, however short. */
const FLICK_SPEED = 0.11
/** Movement before a touch counts as a drag, so a tap stays a tap. */
const SLOP = 6
/** How stiffly a pull past the top gives way. */
const GIVE = 2
const PHONE = '(max-width: 767px)'
const BACK = 'translate 320ms var(--e-drawer)'
const AWAY = 'translate 220ms var(--e-drawer)'
const AWAY_MS = 220

interface Pull {
  startY: number
  startedAt: number
  isDragging: boolean
  canDrag: boolean
  /** Up as well as down: from the header, or from a list with nothing to scroll. */
  canStretch: boolean
}

/** Pulling up past the top gives way less and less, as iOS sheets do. */
const getOffset = (pulled: number) => (pulled >= 0 ? pulled : -Math.sqrt(-pulled) * GIVE)

/** The sheet drags from its header, or from its list when the list is at its top. */
const canStartAt = (sheet: HTMLElement, target: EventTarget | null) => {
  if (!(target instanceof Element) || !globalThis.matchMedia(PHONE).matches) {
    return false
  }

  if (target.closest('[data-slot="dialog-header"]') !== null) {
    return true
  }

  const body = target.closest<HTMLElement>('[data-slot="dialog-body"]')

  return body === null ? sheet.contains(target) : body.scrollTop <= 0
}

/** A pull up stretches the sheet only where it would not scroll a list instead. */
const canStretchAt = (target: EventTarget | null) => {
  if (!(target instanceof Element) || target.closest('[data-slot="dialog-header"]') !== null) {
    return true
  }

  const body = target.closest<HTMLElement>('[data-slot="dialog-body"]')

  return body === null || body.scrollHeight <= body.clientHeight
}

const closeSheet = (sheet: HTMLElement) => {
  sheet.style.transition = AWAY
  sheet.style.translate = '0 calc(100% + 2rem)'

  globalThis.setTimeout(() => {
    sheet.querySelector<HTMLElement>('[data-slot="dialog-header"] [aria-label="Close"]')?.click()
  }, AWAY_MS)
}

const settle = (sheet: HTMLElement, pull: Pull, endY: number) => {
  const pulled = endY - pull.startY
  const speed = pulled / Math.max(1, Date.now() - pull.startedAt)

  if (pulled > sheet.offsetHeight * CLOSE_SHARE || speed > FLICK_SPEED) {
    closeSheet(sheet)

    return
  }

  sheet.style.transition = BACK
  sheet.style.translate = ''
}

const getHandlers = (sheet: HTMLElement) => {
  const pull: Pull = {
    startY: 0,
    startedAt: 0,
    isDragging: false,
    canDrag: false,
    canStretch: false,
  }

  return {
    handleStart: (event: TouchEvent) => {
      const [touch] = event.touches

      pull.canDrag = event.touches.length === 1 && canStartAt(sheet, event.target)
      pull.canStretch = pull.canDrag && canStretchAt(event.target)
      pull.isDragging = false
      pull.startY = touch?.clientY ?? 0
      pull.startedAt = Date.now()
    },
    handleMove: (event: TouchEvent) => {
      const [touch] = event.touches
      const pulled = (touch?.clientY ?? pull.startY) - pull.startY

      const isPulled = pulled > SLOP || (pull.canStretch && pulled < -SLOP)

      if (!pull.canDrag || (!pull.isDragging && !isPulled)) {
        return
      }

      pull.isDragging = true
      event.preventDefault()
      sheet.style.transition = 'none'
      sheet.style.translate = `0 ${String(getOffset(pulled))}px`
    },
    handleEnd: (event: TouchEvent) => {
      const [touch] = event.changedTouches

      if (pull.isDragging) {
        settle(sheet, pull, touch?.clientY ?? pull.startY)
      }

      pull.isDragging = false
    },
  }
}

/**
 * Swipe a phone's sheet down to close it: it follows the finger, gives way when pulled up, and
 * closes on a quarter of its height or a flick; otherwise it springs back. Returns the cleanup.
 */
const attachSheetDrag = (sheet: HTMLElement) => {
  const { handleStart, handleMove, handleEnd } = getHandlers(sheet)

  sheet.addEventListener('touchstart', handleStart, { passive: true })
  sheet.addEventListener('touchmove', handleMove, { passive: false })
  sheet.addEventListener('touchend', handleEnd)
  sheet.addEventListener('touchcancel', handleEnd)

  return () => {
    sheet.removeEventListener('touchstart', handleStart)
    sheet.removeEventListener('touchmove', handleMove)
    sheet.removeEventListener('touchend', handleEnd)
    sheet.removeEventListener('touchcancel', handleEnd)
  }
}

export { attachSheetDrag }
