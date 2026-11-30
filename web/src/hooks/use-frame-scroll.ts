import { useEffect, useRef } from 'react'

const noop = () => {}

export const useFrameScroll = (element: HTMLElement | null, onFrame: () => void) => {
  const latest = useRef(onFrame)
  const frame = useRef<number | null>(null)

  const schedule = useRef(() => {
    frame.current ??= requestAnimationFrame(() => {
      frame.current = null
      latest.current()
    })
  })

  useEffect(() => {
    latest.current = onFrame
    schedule.current()
  })

  useEffect(() => {
    if (element === null) {
      return noop
    }

    const run = schedule.current

    element.addEventListener('scroll', run, { passive: true })

    const observer = new ResizeObserver(run)

    observer.observe(element)

    return () => {
      element.removeEventListener('scroll', run)
      observer.disconnect()

      if (frame.current !== null) {
        cancelAnimationFrame(frame.current)
        frame.current = null
      }
    }
  }, [element])

  return () => {
    schedule.current()
  }
}
