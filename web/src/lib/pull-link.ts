import * as v from 'valibot'

const OWNER = /^[A-Za-z\d](?:[A-Za-z\d-]{0,38})$/u
const REPO = /^[\w.-]{1,100}$/u
const NUMBER = /^[1-9]\d{0,9}$/u
const MAX_PULLS = 50

const PULL_URL =
  /^https:\/\/github\.com\/(?<owner>[^/?#]+)\/(?<repo>[^/?#]+)\/pull\/(?<number>\d+)(?:\/(?:files|commits|checks|changes)(?:\/[^?#]*)?)?\/?(?:[?#].*)?$/u

const pullRefSchema = v.object({
  owner: v.pipe(v.string(), v.regex(OWNER)),
  repo: v.pipe(
    v.string(),
    v.regex(REPO),
    v.check((repo) => repo !== '.' && repo !== '..'),
  ),
  number: v.pipe(v.string(), v.regex(NUMBER)),
})

const pullStatesInputSchema = v.object({
  pulls: v.pipe(v.array(pullRefSchema), v.minLength(1), v.maxLength(MAX_PULLS)),
})

const pullStateSchema = v.object({
  state: v.picklist(['OPEN', 'CLOSED', 'MERGED']),
  isDraft: v.boolean(),
  reviewDecision: v.optional(v.string(), ''),
  title: v.string(),
  number: v.number(),
})

type PullRef = v.InferOutput<typeof pullRefSchema>
type PullState = v.InferOutput<typeof pullStateSchema>
type PullKind = 'merged' | 'open' | 'draft' | 'closed'

const parsePullUrl = (href: string): PullRef | null => {
  const groups = PULL_URL.exec(href)?.groups
  const parsed = v.safeParse(pullRefSchema, groups)

  return parsed.success ? parsed.output : null
}

const getPullKey = ({ owner, repo, number }: PullRef) =>
  `${owner.toLowerCase()}/${repo.toLowerCase()}#${number}`

const getPullKind = (pull: PullState): PullKind => {
  if (pull.state === 'MERGED') {
    return 'merged'
  }

  if (pull.state === 'CLOSED') {
    return 'closed'
  }

  return pull.isDraft ? 'draft' : 'open'
}

const KIND_LABELS: Record<PullKind, string> = {
  merged: 'Merged',
  open: 'Open',
  draft: 'Draft',
  closed: 'Closed',
}

const DECISION_LABELS: Record<string, string> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes requested',
  REVIEW_REQUIRED: 'review required',
}

type PullReview = 'approved' | 'changes'

const REVIEWS: Partial<Record<string, PullReview>> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes',
}

const getPullReview = (pull: PullState): PullReview | null =>
  getPullKind(pull) === 'open' ? (REVIEWS[pull.reviewDecision] ?? null) : null

const getPullLabel = (pull: PullState) => {
  const kind = getPullKind(pull)
  const decision = DECISION_LABELS[pull.reviewDecision]
  const isActive = kind === 'open' || kind === 'draft'

  return isActive && decision !== undefined
    ? `${KIND_LABELS[kind]} · ${decision}`
    : KIND_LABELS[kind]
}

export {
  getPullKey,
  getPullKind,
  getPullLabel,
  getPullReview,
  parsePullUrl,
  pullRefSchema,
  pullStateSchema,
  pullStatesInputSchema,
}

export type { PullKind, PullRef, PullState, PullReview }
