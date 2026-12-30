import * as v from 'valibot'

const reviewTarget = {
  place: v.string(),
  branch: v.string(),
}

/** A picked row as adiff names it: `new:12`, or `old:40` for a row with no new line. */
/** A layer's address as adiff gives it: `3`, or `2.2` for a sublayer. */
const layerAddress = v.pipe(v.string(), v.regex(/^\d+(?:\.\d+)?$/u))

const rowRef = v.pipe(v.string(), v.regex(/^(?:new|old):\d+$/u))

export const commentSchema = v.object({
  id: v.string(),
  key: v.optional(v.string()),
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
  /** A review thread's stand, as adiff reports it (`thread-stand.ts`). */
  stand: v.optional(v.picklist(['gone', 'settled', 'filed', 'waiting', 'answered', 'asked'])),
  doing: v.optional(v.object({ body: v.string(), at: v.string() })),
  /** Placed by adiff at the change to the lines it was written on. */
  isOutdated: v.optional(v.boolean()),
  choices: v.optional(v.array(v.string())),
})

export const reviewCommentSchema = v.object({
  ...reviewTarget,
  path: v.string(),
  reader: v.optional(v.picklist(['agent', 'author'])),
  from: rowRef,
  to: rowRef,
  body: v.pipe(v.string(), v.trim(), v.minLength(1)),
  /** Written in a stacked layer, its lines counted in that layer's own diff. */
  layer: v.optional(layerAddress),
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
  layer: v.nullable(layerAddress),
  /** The version on screen, so the mark is on what was read. */
  blob: v.optional(v.string(), ''),
})

/** A stacked layer: its address and the commits its own diff runs between. */
export const reviewLayerSchema = v.object({
  ...reviewTarget,
  layer: layerAddress,
  from: v.string(),
  at: v.string(),
})

export const reviewLayerFileSchema = v.object({
  ...reviewLayerSchema.entries,
  path: v.string(),
})

export const reviewOutlineSchema = v.object({
  ...reviewTarget,
  isFresh: v.boolean(),
  isWhole: v.boolean(),
})

/** The base adiff answered the outline with, which the review reads when the link names none. */
export const reviewCommitsSchema = v.object({
  ...reviewTarget,
  base: v.string(),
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
  /** In a stack, the layer the file was read in. */
  layer: v.optional(v.string()),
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

/** The review's comments as the diff draws them, and the ids of the ones the agent took. */
export interface LiveState {
  comments: Comment[]
  seen: string[]
}
