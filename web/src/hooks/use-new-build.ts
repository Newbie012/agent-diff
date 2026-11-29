import { useState } from 'react'
import * as v from 'valibot'

import { useInterval } from '@/hooks/use-interval'
import { useWindowEvent } from '@/hooks/use-window-event'
import { BUILD_ID } from '@/lib/build-id'

const POLL_MS = 10_000

const buildSchema = v.object({ id: v.string() })

const fetchBuildId = async () => {
  try {
    const response = await fetch('/build-id', { cache: 'no-store' })

    if (!response.ok) {
      return null
    }

    const parsed = v.safeParse(buildSchema, await response.json())

    return parsed.success ? parsed.output.id : null
  } catch {
    return null
  }
}

export const useNewBuild = () => {
  const [isStale, setIsStale] = useState(false)

  const check = async () => {
    const id = await fetchBuildId()

    if (id !== null && id !== BUILD_ID) {
      setIsStale(true)
    }
  }

  useInterval(
    () => {
      void check()
    },
    isStale ? null : POLL_MS,
  )

  useWindowEvent('focus', () => {
    if (!isStale) {
      void check()
    }
  })

  return isStale
}
