import { useEffect, useRef } from 'react'

const noop = () => {}

export const useResized = (element: Element | null, onResize: () => void) => {
  const latest = useRef(onResize)

  useEffect(() => {
    latest.current = onResize
  })

  useEffect(() => {
    if (element === null) {
      return noop
    }

    const observer = new ResizeObserver(() => {
      latest.current()
    })

    observer.observe(element)

    return () => {
      observer.disconnect()
    }
  }, [element])
}
