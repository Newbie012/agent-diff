import { useEffect, useRef } from 'react'

export const useInterval = (callback: () => void, delay: number | null) => {
  const latest = useRef(callback)

  useEffect(() => {
    latest.current = callback
  })

  useEffect(() => {
    if (delay === null) {
      return undefined
    }

    latest.current()

    const timer = setInterval(() => {
      latest.current()
    }, delay)

    return () => {
      clearInterval(timer)
    }
  }, [delay])
}
