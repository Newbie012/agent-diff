import { useEffect, useRef } from 'react'

/** When the reader last touched or wheeled the page, so a scroll can tell theirs from the page's. */
const useTouchedAt = () => {
  const touchedAt = useRef(0)

  useEffect(() => {
    const mark = () => {
      touchedAt.current = Date.now()
    }

    document.addEventListener('touchmove', mark, { passive: true })
    document.addEventListener('wheel', mark, { passive: true })

    return () => {
      document.removeEventListener('touchmove', mark)
      document.removeEventListener('wheel', mark)
    }
  }, [])

  return touchedAt
}

export { useTouchedAt }
