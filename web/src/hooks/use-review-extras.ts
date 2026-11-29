import { useEffect, useMemo, useState } from 'react'

import { createCoalesced } from '@/lib/coalesce'
import { loadReviewExtras } from '@/lib/review.functions'

interface ReviewTarget {
  deck: string
  point: string
  branch: string
}

type Extras = Awaited<ReturnType<typeof loadReviewExtras>>

const NONE: Extras = { pull: null, remarks: [], drafts: [] }

export const useReviewExtras = ({ deck, point, branch }: ReviewTarget) => {
  const [extras, setExtras] = useState<Extras>(NONE)

  // One read at a time: the live stream asks on every change while an agent works.
  const refresh = useMemo(
    () =>
      createCoalesced(async () => {
        setExtras(await loadReviewExtras({ data: { deck, point, branch, isFresh: true } }))
      }),
    [deck, point, branch],
  )

  useEffect(() => {
    const showing = { isCurrent: true }

    const load = async () => {
      const next = await loadReviewExtras({ data: { deck, point, branch, isFresh: false } })

      if (showing.isCurrent) {
        setExtras(next)
      }
    }

    void load()

    return () => {
      showing.isCurrent = false
    }
  }, [deck, point, branch])

  return { extras, refresh }
}

export type { Extras }
