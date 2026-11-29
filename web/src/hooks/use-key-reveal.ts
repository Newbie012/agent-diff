import { useEffect, useSyncExternalStore } from 'react'

/** How long ⌘ or ctrl must be held alone before the keys show, so ⌘C never flashes them. */
const HOLD_MS = 300

const isModifier = (event: KeyboardEvent) => event.key === 'Meta' || event.key === 'Control'

const listeners = new Set<() => void>()
let isShown = false

const setShown = (next: boolean) => {
  if (next === isShown) {
    return
  }

  isShown = next

  if (next) {
    document.documentElement.dataset['keys'] = ''
  } else {
    delete document.documentElement.dataset['keys']
  }

  listeners.forEach((listener) => {
    listener()
  })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

/** Whether ⌘ is held for the keys right now, for a key that floats in a tooltip (`KeyTip`). */
const useKeysShown = () =>
  useSyncExternalStore(
    subscribe,
    () => isShown,
    () => false,
  )

/**
 * Shows every button's key while ⌘ (or ctrl) is held on its own, as macOS apps do: `data-keys` on
 * <html> turns on each `key-hint` and `key-badge`, and every `KeyTip` opens. Any other key, letting
 * go, or leaving the page hides them again.
 */
const useKeyReveal = () => {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined = undefined

    const hide = () => {
      globalThis.clearTimeout(timer)
      setShown(false)
    }

    const handleDown = (event: KeyboardEvent) => {
      // Holding the modifier repeats its keydown; only the first one starts the wait.
      if (isModifier(event) && event.repeat) {
        return
      }

      if (!isModifier(event)) {
        hide()

        return
      }

      timer = globalThis.setTimeout(() => {
        setShown(true)
      }, HOLD_MS)
    }

    document.addEventListener('keydown', handleDown)
    document.addEventListener('keyup', hide)
    globalThis.addEventListener('blur', hide)

    return () => {
      hide()
      document.removeEventListener('keydown', handleDown)
      document.removeEventListener('keyup', hide)
      globalThis.removeEventListener('blur', hide)
    }
  }, [])
}

/** Mounts the reveal once for the whole page. */
const KeyReveal = () => {
  useKeyReveal()

  return null
}

export { KeyReveal, useKeysShown }
