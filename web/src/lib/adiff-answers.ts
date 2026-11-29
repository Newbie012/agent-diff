import * as v from 'valibot'

import type { ReviewLayer, ReviewThread } from './view-types.ts'

const standSchema = v.picklist(['filed', 'waiting', 'answered', 'asked', 'settled', 'gone'])

const partSchema = v.object({
  path: v.string(),
  /** The file's lines inside the layer's spans. */
  added: v.number(),
  removed: v.number(),
  read: v.boolean(),
  /** The part's open comments, and the loudest of their marks. */
  open: v.number(),
  stand: standSchema,
})

const layerSchema = v.object({
  title: v.string(),
  note: v.optional(v.string(), ''),
  files: v.array(v.string()),
  spans: v.optional(
    v.array(v.object({ path: v.string(), start: v.number(), end: v.number() })),
    [],
  ),
  /** The note in pieces, each placed before (or `after`) a line of a file. */
  prose: v.optional(
    v.array(
      v.object({ path: v.string(), line: v.number(), markdown: v.string(), after: v.boolean() }),
    ),
    [],
  ),
  read: v.optional(v.array(v.string()), []),
  vanished: v.optional(v.array(v.string()), []),
  /** The added and removed lines inside the layer's own spans, as adiff counts them. */
  added: v.number(),
  removed: v.number(),
  /** Every file in the layer is read. */
  done: v.boolean(),
  /** The layer adiff adds for the changed lines no layer claims. */
  unclaimed: v.boolean(),
  /** The layer's open comments, and the loudest of their marks. */
  open: v.number(),
  stand: standSchema,
  parts: v.array(partSchema),
})

const layersReportSchema = v.object({
  stale: v.optional(v.boolean(), false),
  summary: v.optional(v.string(), ''),
  layers: v.array(layerSchema),
})

const layersSchema = v.object({ layers: layersReportSchema })

const turnSchema = v.object({
  voice: v.picklist(['reviewer', 'agent']),
  body: v.string(),
  at: v.string(),
  choices: v.optional(v.array(v.string())),
})

const threadSchema = v.object({
  id: v.string(),
  file: v.string(),
  side: v.picklist(['old', 'new']),
  start: v.number(),
  end: v.number(),
  snippet: v.optional(v.string(), ''),
  body: v.string(),
  at: v.optional(v.string(), ''),
  state: v.string(),
  /** The lines it was written on changed, and it sits at that change. */
  outdated: v.optional(v.boolean(), false),
  settled: v.optional(v.boolean(), false),
  unread: v.optional(v.number(), 0),
  taken: v.optional(v.boolean(), false),
  doing: v.optional(v.object({ body: v.string(), at: v.string() })),
  turns: v.array(turnSchema),
  stand: standSchema,
  section: v.picklist(['asked', 'filed', 'with', 'answered', 'movedOn', 'settled', 'removed']),
  /** Its code is gone from the diff, or changed past rewording: listed, never drawn on a line. */
  movedPast: v.boolean(),
  reworded: v.boolean(),
  about: v.picklist(['branch', 'line']),
  /** It has answers and every one is read: what `comment resolve --read` settles. */
  settleable: v.boolean(),
  /** The layers it is read in, from 1. */
  layers: v.array(v.number()),
})

/** A file's threads drawn on its lines: the open ones and their loudest mark, and the settled. */
const fileMarkSchema = v.object({
  path: v.string(),
  open: v.number(),
  settled: v.number(),
  stand: standSchema,
})

/** A line threads are drawn on, and the loudest mark among all of them, settled counting least. */
const lineMarkSchema = v.object({
  path: v.string(),
  side: v.picklist(['old', 'new']),
  line: v.number(),
  open: v.number(),
  settled: v.number(),
  stand: standSchema,
})

/** The headline's two numbers, as adiff counts them: questions waiting on you, answers to read. */
const countsSchema = v.object({ asked: v.number(), unread: v.number() })

const threadsSchema = v.object({
  comments: v.array(threadSchema),
  counts: v.optional(countsSchema),
  files: v.array(fileMarkSchema),
  lines: v.array(lineMarkSchema),
})

const markedSchema = v.object({ layers: v.optional(layersReportSchema) })

type AdiffThread = v.InferOutput<typeof threadSchema>
type AdiffLayer = v.InferOutput<typeof layerSchema>

/**
 * There is no comment about a whole branch in adiff, so a request about the branch (`layers ask`)
 * sits on the first line of the first file and opens with this sentence, which the panel leaves out.
 */
const BRANCH_ASK = 'About this branch, not about this line. '

const toThread = (thread: AdiffThread): ReviewThread => ({
  id: thread.id,
  file: thread.about === 'branch' ? '' : thread.file,
  isAboutBranch: thread.about === 'branch',
  side: thread.side,
  start: thread.start,
  end: thread.end,
  snippet: thread.snippet,
  body: thread.about === 'branch' ? thread.body.replace(BRANCH_ASK, '') : thread.body,
  at: thread.at,
  isSettled: thread.settled,
  isMovedPast: thread.movedPast,
  isOutdated: thread.outdated,
  isTaken: thread.taken,
  isSettleable: thread.settleable,
  stand: thread.stand,
  section: thread.section,
  layers: thread.layers,
  state: thread.state,
  unread: thread.unread,
  doing: thread.doing,
  turns: thread.turns,
})

const toLayer = ({ done, unclaimed, parts, ...layer }: AdiffLayer): ReviewLayer => ({
  ...layer,
  isDone: done,
  isRemainder: unclaimed,
  parts: parts.map(({ read, ...part }) => ({ ...part, isRead: read })),
})

type LayersReport = v.InferOutput<typeof layersReportSchema>
type ThreadsReport = v.InferOutput<typeof threadsSchema>

/** The outline's fields `layers show` answers. */
const toLayerFields = (told: LayersReport) => ({
  summary: told.summary,
  isLayersStale: told.stale,
  unclaimedLines: told.layers.reduce(
    (sum, layer) => (layer.unclaimed ? sum + layer.added + layer.removed : sum),
    0,
  ),
  layers: told.layers.map((layer) => toLayer(layer)),
})

/** The outline's fields `comment list` answers. */
const toCommentFields = (listed: ThreadsReport) => ({
  threads: listed.comments.map((thread) => toThread(thread)),
  fileMarks: listed.files,
  lineMarks: listed.lines,
  threadCounts: listed.counts ?? null,
})

export {
  layersSchema,
  markedSchema,
  threadsSchema,
  toCommentFields,
  toLayer,
  toLayerFields,
  toThread,
}

export type { AdiffLayer, AdiffThread }
