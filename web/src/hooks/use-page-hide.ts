import { useEffect, useRef } from 'react'

export const usePageHide = (onHide: () => void) => {
  const latest = useRef(onHide)

  useEffect(() => {
    latest.current = onHide
  })

  useEffect(() => {
    const hide = () => {
      latest.current()
    }

    const change = () => {
      if (document.visibilityState === 'hidden') {
        latest.current()
      }
    }

    globalThis.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', change)

    return () => {
      globalThis.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', change)
    }
  }, [])
}
