import type { KnownComments } from '@/hooks/use-known-comments'
import { postComment, resolveComment } from '@/lib/decks.functions'
import type { Comment } from '@/lib/live-schema'
import { refreshLive } from '@/lib/live-store'

import type { ThreadActions } from './line-thread'

const getThreadActions = (deck: string, known: KnownComments): ThreadActions => ({
  ...known,
  handleReply: async (root: Comment, body: string) => {
    await postComment({
      data: {
        deck,
        point: root.point,
        revision: root.revision,
        path: root.path,
        side: root.side,
        start: root.start,
        end: root.end,
        code: root.code,
        body,
        parent: root.id,
        media: root.media ?? null,
        time: root.time ?? null,
        pinX: root.pinX ?? null,
        pinY: root.pinY ?? null,
      },
    })

    await refreshLive(deck)
  },
  handleResolve: async (root: Comment, resolved: boolean) => {
    await resolveComment({ data: { deck, id: root.id, resolved } })
    await refreshLive(deck)
  },
})

export { getThreadActions }
