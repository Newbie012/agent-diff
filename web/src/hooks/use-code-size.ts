import { useEffect } from 'react'

import { useReviewPrefs } from '@/hooks/use-review-prefs'

const showCodeSize = (px: number) => {
  document.documentElement.style.setProperty('--code-size', `${String(px)}px`)
}

/** Puts the viewer's code size on the page, from the review's preferences. */
const useCodeSize = () => {
  const { codeSize } = useReviewPrefs()

  useEffect(() => {
    showCodeSize(codeSize)
  }, [codeSize])
}

const CodeSizeVar = () => {
  useCodeSize()

  return null
}

export { CodeSizeVar, showCodeSize }
