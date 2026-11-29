import type { Comment, LiveState, Status } from './live-schema.ts'
import type { PointSummary } from './view-types.ts'

type QueueState = Status['state']

interface Activity {
  kind: 'new' | 'sent' | 'seen'
  text: string
  title: string
}

const GROUPS: readonly (readonly [QueueState, string])[] = [
  ['now', 'Working on now'],
  ['yours', 'Waits for you'],
  ['mine', 'On me'],
  ['done', 'Resolved'],
]

const getLatest = (comments: Comment[], author: Comment['author']) =>
  comments.findLast((comment) => comment.author === author)?.at ?? ''

const getYourLatest = (live: LiveState, id: string, comments: Comment[]) => {
  const answer = live.answers[id]
  const hasAnswer = Boolean(answer?.choice) || Boolean(answer?.note)
  const answeredAt = hasAnswer ? (answer?.updatedAt ?? '') : ''

  return [answeredAt, getLatest(comments, 'you')].toSorted().at(-1) ?? ''
}

const getStatus = (live: LiveState, { id, hasOptions }: PointSummary): Status => {
  const status = live.statuses[id]
  const pointComments = live.comments.filter((comment) => comment.point === id)
  const yourLatest = getYourLatest(live, id, pointComments)
  const isAfterStatus = status?.at === undefined || yourLatest > status.at

  const isNewer =
    yourLatest !== '' &&
    yourLatest > getLatest(pointComments, 'claude') &&
    status?.state !== 'now' &&
    isAfterStatus

  if (isNewer) {
    return { state: 'mine', text: '' }
  }

  return status ?? { state: hasOptions ? 'yours' : 'done', text: '' }
}

const isSeen = (live: LiveState, comment: Comment) =>
  comment.seenAt !== undefined || live.seen.includes(comment.id)

const getActivity = (
  live: LiveState,
  { id, viewedAt }: { id: string; viewedAt: string },
): Activity | null => {
  const last = live.comments
    .filter((comment) => comment.point === id)
    .reduce<Comment | null>(
      (latest, comment) => (latest === null || comment.at > latest.at ? comment : latest),
      null,
    )

  if (last === null) {
    return null
  }

  if (last.author === 'claude') {
    return last.at > viewedAt ? { kind: 'new', text: '●', title: 'New reply from the agent' } : null
  }

  if (isSeen(live, last)) {
    return { kind: 'seen', text: '✓✓', title: 'The agent picked up your comment' }
  }

  return { kind: 'sent', text: '✓', title: 'Sent, not picked up yet' }
}

const getNextOpen = (points: PointSummary[], live: LiveState, current: string) => {
  const index = points.findIndex((point) => point.id === current)
  const ordered = [...points.slice(index + 1), ...points.slice(0, index)]

  return ordered.find((point) => getStatus(live, point).state === 'yours')
}

const getRevision = (live: LiveState, id: string) => (live.revisions[id] ?? 0) + 1

export { getActivity, getNextOpen, getRevision, getStatus, GROUPS, isSeen }
export type { Activity, QueueState }
