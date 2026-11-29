import * as v from 'valibot'

const reviewTarget = {
  deck: v.string(),
  point: v.string(),
  branch: v.string(),
}

/** A picked row as adiff names it: `new:12`, or `old:40` for a row with no new line. */
const rowRef = v.pipe(v.string(), v.regex(/^(?:new|old):\d+$/u))

export const commentSchema = v.object({
  id: v.string(),
  key: v.optional(v.string()),
  point: v.string(),
  revision: v.number(),
  path: v.nullable(v.string()),
  side: v.picklist(['old', 'new']),
  start: v.nullable(v.number()),
  end: v.nullable(v.number()),
  code: v.optional(v.string(), ''),
  body: v.string(),
  author: v.picklist(['you', 'claude']),
  parent: v.nullable(v.string()),
  at: v.string(),
  seenAt: v.optional(v.string()),
  resolved: v.optional(v.boolean()),
  media: v.nullish(v.string()),
  time: v.nullish(v.number()),
  pinX: v.nullish(v.number()),
  pinY: v.nullish(v.number()),
  /** A review thread's stand, as adiff reports it (`thread-stand.ts`). */
  stand: v.optional(v.picklist(['gone', 'settled', 'filed', 'waiting', 'answered', 'asked'])),
  doing: v.optional(v.object({ body: v.string(), at: v.string() })),
  /** Placed by adiff at the change to the lines it was written on. */
  isOutdated: v.optional(v.boolean()),
  choices: v.optional(v.array(v.string())),
})

export const answerSchema = v.object({
  choice: v.nullish(v.string()),
  note: v.optional(v.string(), ''),
  updatedAt: v.optional(v.string()),
})

export const statusSchema = v.object({
  state: v.picklist(['yours', 'mine', 'done', 'now']),
  text: v.optional(v.string(), ''),
  at: v.optional(v.string()),
})

export const newCommentSchema = v.object({
  deck: v.string(),
  point: v.string(),
  revision: v.number(),
  path: v.nullable(v.string()),
  side: v.picklist(['old', 'new']),
  start: v.nullable(v.number()),
  end: v.nullable(v.number()),
  code: v.string(),
  body: v.pipe(v.string(), v.trim(), v.minLength(1)),
  parent: v.nullable(v.string()),
  media: v.optional(v.nullable(v.string())),
  time: v.optional(v.nullable(v.pipe(v.number(), v.minValue(0)))),
  pinX: v.optional(v.nullable(v.pipe(v.number(), v.minValue(0), v.maxValue(1)))),
  pinY: v.optional(v.nullable(v.pipe(v.number(), v.minValue(0), v.maxValue(1)))),
})

export const answerInputSchema = v.object({
  deck: v.string(),
  point: v.string(),
  choice: v.nullable(v.string()),
  note: v.string(),
})

export const resolveInputSchema = v.object({
  deck: v.string(),
  id: v.string(),
  resolved: v.boolean(),
})

export const uploadInputSchema = v.object({
  deck: v.string(),
  type: v.picklist(['image/png', 'image/jpeg', 'image/gif', 'image/webp']),
  data: v.pipe(v.string(), v.base64()),
})

export const reviewCommentSchema = v.object({
  ...reviewTarget,
  path: v.string(),
  from: rowRef,
  to: rowRef,
  body: v.pipe(v.string(), v.trim(), v.minLength(1)),
})

export const reviewReplySchema = v.object({
  ...reviewTarget,
  id: v.string(),
  body: v.pipe(v.string(), v.trim(), v.minLength(1)),
})

export const reviewSettleSchema = v.object({
  ...reviewTarget,
  id: v.string(),
  settled: v.boolean(),
})

export const reviewMarkSchema = v.object({
  ...reviewTarget,
  path: v.string(),
  /** The layer's address, `3` or `2.2`, for a file more than one layer holds. */
  layer: v.nullable(v.pipe(v.string(), v.regex(/^\d+(?:\.\d+)?$/u))),
  /** The version on screen, so the mark is on what was read. */
  blob: v.optional(v.string(), ''),
})

export const reviewOutlineSchema = v.object({
  ...reviewTarget,
  isFresh: v.boolean(),
  isWhole: v.boolean(),
})

export const reviewPartsSchema = v.object({
  ...reviewTarget,
  parts: v.array(v.picklist(['comments', 'state', 'layers'])),
})

export const reviewFileSchema = v.object({
  ...reviewTarget,
  path: v.string(),
  fingerprint: v.string(),
})

export const reviewSinceSchema = v.object({
  ...reviewTarget,
  path: v.string(),
  /** The version marked reviewed, and the version now: together they name the diff. */
  reviewed: v.string(),
  blob: v.string(),
})

export const reviewActSchema = v.object({
  ...reviewTarget,
  act: v.picklist(['remove', 'restore', 'read', 'settleRead', 'askLayers', 'sendDrafts']),
  id: v.optional(v.string(), ''),
})

export const reviewExtrasSchema = v.object({ ...reviewTarget, isFresh: v.boolean() })

export const reviewBaseSchema = v.object({ ...reviewTarget, ref: v.nullable(v.string()) })

export const reviewSearchSchema = v.object({
  ...reviewTarget,
  term: v.pipe(v.string(), v.minLength(1)),
})

export const reviewRemarkSchema = v.object({
  ...reviewTarget,
  id: v.string(),
  act: v.picklist(['accept', 'reply', 'dismiss', 'restore']),
  body: v.optional(v.string()),
})

export const reviewDraftSchema = v.object({
  ...reviewTarget,
  id: v.string(),
  body: v.nullable(v.string()),
})

export const reviewTargetOnlySchema = v.object(reviewTarget)

export type Comment = v.InferOutput<typeof commentSchema>
export type Answer = v.InferOutput<typeof answerSchema>
export type Status = v.InferOutput<typeof statusSchema>
export type NewComment = v.InferOutput<typeof newCommentSchema>

export interface LiveState {
  comments: Comment[]
  answers: Record<string, Answer>
  statuses: Record<string, Status>
  task: string
  seen: string[]
  revisions: Record<string, number>
  stamp: string
}
