import { useEffect, useLayoutEffect, useRef } from 'react'

export const useMounted = (onMount: () => void, onUnmount: () => void) => {
  const latest = useRef({ onMount, onUnmount })

  useEffect(() => {
    latest.current = { onMount, onUnmount }
  })

  useLayoutEffect(() => {
    latest.current.onMount()

    return () => {
      latest.current.onUnmount()
    }
  }, [])
}
