import { useEffect, useState } from 'react'

const noop = () => {}

/**
 * Keeps something on screen for `leaveMs` after it closes, so it can animate out: `isShown` stays
 * true and `isLeaving` turns true until the time is up.
 */
const useLeaving = (isOpen: boolean, leaveMs: number) => {
  const [isKept, setIsKept] = useState(isOpen)

  if (isOpen && !isKept) {
    setIsKept(true)
  }

  useEffect(() => {
    if (isOpen || !isKept) {
      return noop
    }

    const timer = setTimeout(() => {
      setIsKept(false)
    }, leaveMs)

    return () => {
      clearTimeout(timer)
    }
  }, [isOpen, isKept, leaveMs])

  return { isShown: isOpen || isKept, isLeaving: !isOpen && isKept }
}

export { useLeaving }
