import { useKnownComments } from '@/hooks/use-known-comments'
import { getRevision } from '@/lib/deck-status'
import { postComment } from '@/lib/decks.functions'
import type { LiveState } from '@/lib/live-schema'
import { refreshLive } from '@/lib/live-store'
import { getPicked, toRange } from '@/lib/threads'
import type { RenderedRow } from '@/lib/view-types'

import type { FileSelection } from './diff-row'
import { getThreadActions } from './thread-actions'
import { useLineSelection } from './use-line-selection'

const useLineComments = ({
  deck,
  point,
  live,
}: {
  deck: string
  point: string
  live: LiveState
}) => {
  const lines = useLineSelection()
  const known = useKnownComments(live.comments)
  const revision = getRevision(live, point)

  const forFile = (key: string, path: string, rows: RenderedRow[]): FileSelection => {
    const state = lines.forFile(key, rows)

    return {
      ...state,
      handlePost: async (body: string) => {
        const picked = state.selected ? getPicked(rows, state.selected) : null

        if (picked === null) {
          return
        }

        const range = { ...toRange(picked), code: picked.code }

        await postComment({ data: { deck, point, revision, path, ...range, body, parent: null } })

        await refreshLive(deck)
        lines.clear()
      },
    }
  }

  return { revision, actions: getThreadActions(deck, known), forFile }
}

export { useLineComments }
