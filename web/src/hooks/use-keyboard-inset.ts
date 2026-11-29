import { useEffect } from 'react'

/**
 * While mounted, keeps `--kb` on the page at the height the on-screen keyboard (and Safari's bar
 * above it) covers at the bottom of the window, read from the visual viewport, so a box fixed to
 * the bottom can sit just above the keyboard.
 */
const useKeyboardInset = (isOn: boolean) => {
  useEffect(() => {
    const view = globalThis.visualViewport

    if (!isOn || view === null) {
      return () => {}
    }

    const root = document.documentElement

    const place = () => {
      const covered = Math.max(0, window.innerHeight - view.height - view.offsetTop)

      root.style.setProperty('--kb', `${String(covered)}px`)
    }

    place()
    view.addEventListener('resize', place)
    view.addEventListener('scroll', place)

    return () => {
      view.removeEventListener('resize', place)
      view.removeEventListener('scroll', place)
      root.style.removeProperty('--kb')
    }
  }, [isOn])
}

export { useKeyboardInset }
