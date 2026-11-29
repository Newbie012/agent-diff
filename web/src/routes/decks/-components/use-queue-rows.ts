import { useViewed } from '@/hooks/use-viewed'
import { getActivity, getStatus } from '@/lib/deck-status'
import type { LiveState } from '@/lib/live-schema'
import type { DeckSummary } from '@/lib/view-types'
import { getViewedAt } from '@/lib/viewed-store'

import type { Row } from './queue-group'

const IMAGE_TOKEN = /!\[[^\]]*\]\([^)]*\)/gu

type LiveComment = LiveState['comments'][number]

const toLastMessage = (comment: LiveComment | undefined) => {
  if (comment === undefined) {
    return null
  }

  const body = comment.body.replaceAll(IMAGE_TOKEN, '[screenshot]').trim()

  return { author: comment.author, body, at: comment.at }
}

const useQueueRows = ({
  live,
  summary,
  current,
}: {
  live: LiveState
  summary: DeckSummary
  current: string | undefined
}) => {
  const viewed = useViewed()

  return summary.points.map((point): Row => ({
    point,
    state: getStatus(live, point).state,
    last: toLastMessage(live.comments.findLast((comment) => comment.point === point.id)),
    activity:
      point.id === current
        ? null
        : getActivity(live, { id: point.id, viewedAt: getViewedAt(viewed, point.id) }),
  }))
}

export { useQueueRows }
