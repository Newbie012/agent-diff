import { useEffect, useMemo, useState } from 'react'

import { createCoalesced } from '@/lib/coalesce'
import { loadReviewExtras } from '@/lib/review.functions'

interface ReviewTarget {
  place: string
  branch: string
}

type Extras = Awaited<ReturnType<typeof loadReviewExtras>>

const NONE: Extras = { pull: null, remarks: [], drafts: [] }

export const useReviewExtras = ({ place, branch }: ReviewTarget) => {
  const [extras, setExtras] = useState<Extras>(NONE)

  // One read at a time: the live stream asks on every change while an agent works.
  const refresh = useMemo(
    () =>
      createCoalesced(async () => {
        setExtras(await loadReviewExtras({ data: { place, branch, isFresh: true } }))
      }),
    [place, branch],
  )

  useEffect(() => {
    const showing = { isCurrent: true }

    const load = async () => {
      const next = await loadReviewExtras({ data: { place, branch, isFresh: false } })

      if (showing.isCurrent) {
        setExtras(next)
      }
    }

    void load()

    return () => {
      showing.isCurrent = false
    }
  }, [place, branch])

  return { extras, refresh }
}

export type { Extras }
