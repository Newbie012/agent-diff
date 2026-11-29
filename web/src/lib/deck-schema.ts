import * as v from 'valibot'

const nullableString = v.nullish(v.string())

export const segmentSchema = v.object({
  sha: v.string(),
  path: v.string(),
  start: nullableString,
  anchor: nullableString,
  at: v.nullish(v.number()),
})

export const paneSchema = v.object({
  label: v.string(),
  text: v.string(),
  proposed: v.boolean(),
  segments: v.array(segmentSchema),
})

export const codeBlockSchema = v.object({
  kind: v.literal('code'),
  title: v.optional(v.string()),
  summary: v.optional(v.string()),
  before: paneSchema,
  after: paneSchema,
})

export const shotSchema = v.object({
  label: v.string(),
  src: v.string(),
  alt: v.string(),
  width: v.optional(v.number()),
  story: v.optional(v.string()),
})

export const mediaBlockSchema = v.object({
  kind: v.literal('media'),
  title: v.optional(v.string()),
  shots: v.array(shotSchema),
})

export const takeBlockSchema = v.object({
  kind: v.literal('take'),
  markdown: v.string(),
})

export const storyBlockSchema = v.object({
  kind: v.literal('story'),
  storyId: v.string(),
  title: v.string(),
  component: v.string(),
  image: v.string(),
  url: v.string(),
  pr: v.string(),
  source: v.optional(v.string()),
})

export const recordingBlockSchema = v.object({
  kind: v.literal('recording'),
  title: v.string(),
  spec: v.string(),
  file: v.string(),
  pr: v.string(),
  worktree: v.optional(v.string()),
  video: v.string(),
  poster: v.optional(v.string()),
})

export const wordingRowSchema = v.object({
  label: v.optional(v.string()),
  before: v.string(),
  after: v.string(),
})

export const wordingBlockSchema = v.object({
  kind: v.literal('wording'),
  title: v.optional(v.string()),
  rows: v.array(wordingRowSchema),
})

export const reviewFileSchema = v.object({
  path: v.string(),
  status: v.picklist(['added', 'modified', 'deleted']),
})

export const reviewBlockSchema = v.object({
  kind: v.literal('review'),
  title: v.optional(v.string()),
  branch: v.string(),
  base: v.optional(
    v.union([v.string(), v.object({ sha: v.string(), label: v.optional(v.string()) })]),
  ),
  repo: v.optional(v.string()),
  head: v.optional(v.object({ sha: v.string() })),
  files: v.optional(v.array(reviewFileSchema)),
})

export const blockSchema = v.variant('kind', [
  codeBlockSchema,
  reviewBlockSchema,
  mediaBlockSchema,
  takeBlockSchema,
  storyBlockSchema,
  recordingBlockSchema,
  wordingBlockSchema,
])

export const optionSchema = v.object({
  value: v.string(),
  label: v.string(),
  hint: v.optional(v.string()),
  recommended: v.optional(v.boolean()),
  blocks: v.optional(v.array(blockSchema)),
})

export const pointFrontmatterSchema = v.object({
  id: v.string(),
  num: v.string(),
  title: v.string(),
  short: v.optional(v.string()),
  section: v.string(),
  options: v.array(optionSchema),
  notePlaceholder: v.optional(v.string()),
  blocks: v.array(blockSchema),
})

export const sectionSchema = v.object({
  id: v.string(),
  title: v.string(),
  domain: v.pipe(v.string(), v.trim(), v.minLength(1, 'every section needs a sidebar domain name')),
})

export const deckSchema = v.object({
  title: v.string(),
  repo: v.string(),
  worktrees: v.record(v.string(), v.string()),
  sections: v.array(sectionSchema),
  order: v.array(v.string()),
})

export const deckExtrasSchema = v.object({
  sections: v.optional(v.array(sectionSchema), []),
  order: v.optional(v.array(v.string()), []),
})

export type Segment = v.InferOutput<typeof segmentSchema>
export type Pane = v.InferOutput<typeof paneSchema>
export type CodeBlock = v.InferOutput<typeof codeBlockSchema>
export type ReviewBlock = v.InferOutput<typeof reviewBlockSchema>
export type ReviewFile = v.InferOutput<typeof reviewFileSchema>
export type StoryBlock = v.InferOutput<typeof storyBlockSchema>
export type RecordingBlock = v.InferOutput<typeof recordingBlockSchema>
export type WordingRow = v.InferOutput<typeof wordingRowSchema>
export type Block = v.InferOutput<typeof blockSchema>
export type Option = v.InferOutput<typeof optionSchema>
export type PointFrontmatter = v.InferOutput<typeof pointFrontmatterSchema>
export type Deck = v.InferOutput<typeof deckSchema>

export interface Point extends PointFrontmatter {
  prose: string
}
