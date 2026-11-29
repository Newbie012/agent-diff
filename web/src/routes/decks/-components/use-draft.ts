import { useState } from 'react'

import type { PointView } from '@/lib/view-types'

interface Draft {
  point: string
  value: string
}

const useDraft = (point: string) => {
  const [draft, setDraft] = useState<Draft | null>(null)

  if (draft !== null && draft.point !== point) {
    setDraft(null)
  }

  const handleDraft = (value: string | null) => {
    setDraft(value === null ? null : { point, value })
  }

  return { draft: draft?.point === point ? draft.value : null, handleDraft }
}

const getShownOption = (view: PointView, draft: string | null, sent: string | null) => {
  const shown = draft ?? sent

  return (
    view.options.find((option) => option.value === shown) ??
    view.options.find((option) => option.recommended === true) ??
    null
  )
}

export { getShownOption, useDraft }
