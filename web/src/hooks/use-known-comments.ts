import { useState } from 'react'

import type { Comment } from '@/lib/review-schema'
import { getCommentKey } from '@/lib/threads'

interface KnownComments {
  isNew: (comment: Comment) => boolean
  markKnown: (entered: Comment[]) => void
}

const useKnownComments = (comments: Comment[]): KnownComments => {
  const [known, setKnown] = useState(
    () => new Set(comments.map((comment) => getCommentKey(comment))),
  )

  return {
    isNew: (comment: Comment) => !known.has(getCommentKey(comment)),
    markKnown: (entered: Comment[]) => {
      setKnown(
        (previous) => new Set([...previous, ...entered.map((comment) => getCommentKey(comment))]),
      )
    },
  }
}

export { useKnownComments }
export type { KnownComments }
