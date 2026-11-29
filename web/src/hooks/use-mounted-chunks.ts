import { startTransition, useEffect, useState } from 'react'

/**
 * How many of a long list's chunks to mount: the first few at once, then a few more in each
 * background transition until all are, and at once every chunk up to the one that is wanted.
 */
export const useMountedChunks = (
  total: number,
  { wanted, first, step }: { wanted: number; first: number; step: number },
) => {
  const [mounted, setMounted] = useState(first)
  const shown = Math.min(total, Math.max(mounted, wanted))

  useEffect(() => {
    if (shown >= total) {
      return undefined
    }

    const id = setTimeout(() => {
      startTransition(() => {
        setMounted(shown + step)
      })
    }, 0)

    return () => {
      clearTimeout(id)
    }
  }, [shown, total, step])

  return shown
}
