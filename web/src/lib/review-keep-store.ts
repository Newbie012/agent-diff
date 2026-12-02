import * as v from 'valibot'

const KEPT_PREFIX = 'adiff-review'

const lineSchema = v.object({
  old: v.nullable(v.number()),
  new: v.nullable(v.number()),
})

const scrollSchema = v.object({
  path: v.string(),
  fingerprint: v.string(),
  top: v.number(),
  line: v.nullable(lineSchema),
  /** How far below the diff's top the line's row sat, so the same rows come back to the pixel. */
  offset: v.optional(v.nullable(v.number()), null),
})

const keptSchema = v.object({
  version: v.literal(1),
  head: v.string(),
  selected: v.string(),
  cursor: v.string(),
  collapsed: v.array(v.string()),
  isHidingReviewed: v.boolean(),
  isLayered: v.boolean(),
  layerOpen: v.record(v.string(), v.boolean()),
  isPanelOpen: v.boolean(),
  focus: v.picklist(['tree', 'diff']),
  row: v.number(),
  context: v.union([v.number(), v.literal('whole')]),
  opened: v.optional(v.record(v.string(), v.array(v.tuple([v.number(), v.number()]))), {}),
  isWrapped: v.boolean(),
  lead: v.optional(v.picklist(['diff', 'threads']), 'diff'),
  pile: v.optional(
    v.nullable(
      v.array(v.object({ id: v.string(), section: v.picklist(['asked', 'answered', 'movedOn']) })),
    ),
    null,
  ),
  threadAt: v.optional(v.nullable(v.string()), null),
  scroll: v.nullable(scrollSchema),
  rail: v.number(),
})

type KeptReview = v.InferOutput<typeof keptSchema>
type KeptScroll = v.InferOutput<typeof scrollSchema>
type KeptLine = v.InferOutput<typeof lineSchema>

interface KeptAddress {
  place: string
  branch: string
}

const getKeptKey = ({ place, branch }: KeptAddress) => [KEPT_PREFIX, place, branch].join('|')

const readKept = (key: string): KeptReview | null => {
  try {
    const parsed = v.safeParse(keptSchema, JSON.parse(sessionStorage.getItem(key) ?? 'null'))

    return parsed.success ? parsed.output : null
  } catch {
    return null
  }
}

const writeKept = (key: string, kept: KeptReview) => {
  try {
    sessionStorage.setItem(key, JSON.stringify(kept))

    return true
  } catch {
    return false
  }
}

export { getKeptKey, readKept, writeKept }
export type { KeptAddress, KeptLine, KeptReview, KeptScroll }
