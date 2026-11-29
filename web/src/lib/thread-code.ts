import * as v from 'valibot'

import type { RenderedRow, ReviewThread } from './view-types.ts'

const askSchema = v.object({
  id: v.string(),
  file: v.string(),
  start: v.number(),
  end: v.number(),
  at: v.string(),
  snippet: v.string(),
  isMovedPast: v.boolean(),
  isOutdated: v.boolean(),
})

const threadCodeSchema = v.object({
  deck: v.string(),
  point: v.string(),
  branch: v.string(),
  threads: v.array(askSchema),
})

type ThreadCodeAsk = v.InferOutput<typeof askSchema>

/**
 * The code a thread card carries: what changed under it since it was written (`changed`), the
 * lines it is on as they are now (`now`), or your old lines alone when what replaced them is not
 * found (`before`). `marked` says which rows hold the lines the comment was written on.
 */
interface ThreadCode {
  said: 'changed' | 'now' | 'before'
  rows: RenderedRow[]
  marked: boolean[]
}

const toAsk = (thread: ReviewThread): ThreadCodeAsk => ({
  id: thread.id,
  file: thread.file,
  start: thread.start,
  end: thread.end,
  at: thread.at,
  snippet: thread.snippet,
  isMovedPast: thread.isMovedPast,
  isOutdated: thread.isOutdated,
})

export { threadCodeSchema, toAsk }
export type { ThreadCode, ThreadCodeAsk }
