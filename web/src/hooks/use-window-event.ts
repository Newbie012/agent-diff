import { useEffect, useRef } from 'react'

export const useWindowEvent = <Name extends keyof WindowEventMap>(
  name: Name,
  handler: (event: WindowEventMap[Name]) => void,
) => {
  const latest = useRef(handler)

  useEffect(() => {
    latest.current = handler
  })

  useEffect(() => {
    const listener = (event: WindowEventMap[Name]) => {
      latest.current(event)
    }

    globalThis.addEventListener(name, listener)

    return () => {
      globalThis.removeEventListener(name, listener)
    }
  }, [name])
}
