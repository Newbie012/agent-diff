import { useEffect, useRef } from 'react'

export const useOnShown = (key: string, onShown: () => void) => {
  const latest = useRef(onShown)

  useEffect(() => {
    latest.current = onShown
  })

  useEffect(() => {
    if (key !== '') {
      latest.current()
    }
  }, [key])
}
