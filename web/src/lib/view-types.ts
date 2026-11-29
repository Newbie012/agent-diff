import type { StoryBlock } from './deck-schema.ts'
import type {
  CommentMark,
  FileMark,
  LayerPart,
  LineMark,
  ThreadSection,
  ThreadStand,
} from './mark-types.ts'

/** What a fold of unchanged lines hides: their first and last line in the new file. */
export interface RowFold {
  first: number
  last: number
  count: number
  isTop: boolean
  isBottom: boolean
}

export interface RenderedRow {
  op: 'ctx' | 'add' | 'del' | 'gap'
  old: number | null
  new: number | null
  code: string
  html: string
  fold?: RowFold
  /** The layers whose spans hold the row, from 1 (a review's rows only). */
  layers?: number[]
  /** The layers that, open, keep this changed row in place as a quiet line, from 1. */
  quietIn?: number[]
  /** Set while a layer that keeps this row quiet is open; a fold of another layer's lines has `others`. */
  quiet?: QuietMark
  others?: { range: readonly [number, number]; count: number; isOpen: boolean }
}

/** A row another layer explains (`layer`, its address, null for none), drawn in place in faint ink. */
export interface QuietMark {
  layer: string | null
  title: string
  place: 'one' | 'top' | 'mid' | 'end'
}

export interface RenderedFile {
  path: string
  oldSha: string | null
  newSha: string | null
  proposed: boolean
  isNew: boolean
  rows: RenderedRow[]
}

export interface RenderedCode {
  kind: 'code'
  title: string | undefined
  summary: string | undefined
  files: RenderedFile[]
}

export interface RenderedReviewFile extends RenderedFile {
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'copied'
  previousPath: string
  isBinary: boolean
  isGenerated: boolean
  image: { old: boolean; new: boolean } | null
  fingerprint: string
  enclosedBy: number[]
  /** Lines the branch adds to the file and removes from it, so a list can say how big it is. */
  added: number
  removed: number
  /** The file's content as git names it (empty from an older adiff). */
  blob: string
  /** These rows run from the version marked reviewed to now, not from the base. */
  isSince?: boolean
}

export interface LayerSpan {
  path: string
  start: number
  end: number
}

/** A piece of a layer's note, placed before a line of a file, or after it. */
export interface LayerProse {
  path: string
  line: number
  markdown: string
  after: boolean
}

export interface ReviewLayer extends CommentMark {
  /** The number the screen shows, as adiff gives it: `3`, or `2.2` for a sublayer. */
  address: string
  /** A sublayer's ticket by its number, and its place under that ticket from 1; null for others. */
  ticket: number | null
  sublayer: number | null
  title: string
  note: string
  /** The note in pieces, in the order the agent wrote them. */
  prose: LayerProse[]
  files: string[]
  /** The lines the layer explains: new-file lines, or old ones for a removed line. */
  spans: LayerSpan[]
  read: string[]
  vanished: string[]
  /** The lines inside the layer's own spans, so a file several layers share counts its part. */
  added: number
  removed: number
  /** Whether adiff calls the layer read: every file in it is. */
  isDone: boolean
  /** The `not in any layer` layer adiff adds for the changed lines no layer claims. */
  isRemainder: boolean
  /** One per file the layer names, with that file's lines inside the layer's spans. */
  parts: LayerPart[]
}

/**
 * A layer that holds sublayers: a title and a note, its code in its sublayers. Every count is
 * adiff's rollup of them, never the page's.
 */
export interface ReviewTicket extends CommentMark {
  number: number
  address: string
  title: string
  note: string
  /** Its sublayers' positions in the review's `layers`, from 1. */
  layers: number[]
  sublayers: number
  sublayersDone: number
  files: string[]
  added: number
  removed: number
  /** Every sublayer is read. */
  isDone: boolean
}

/** What `layers show` answers about the layers, as the page keeps it. */
export interface LayerFields {
  layers: ReviewLayer[]
  tickets: ReviewTicket[]
}

export interface ReviewTurn {
  voice: 'reviewer' | 'agent'
  body: string
  at: string
  /** Answers the agent offered with a question, to pick with one tap. */
  choices?: string[] | undefined
}

export interface ReviewThread {
  id: string
  /** Empty for a thread about the whole branch. */
  file: string
  /** A request about the branch, such as for a reading order: drawn on no file and no line. */
  isAboutBranch: boolean
  side: 'old' | 'new'
  start: number
  end: number
  snippet: string
  body: string
  at: string
  isSettled: boolean
  /** The code it was written on is gone or changed past rewording: listed, never drawn. */
  isMovedPast: boolean
  /** The lines it was written on changed since: it sits where they are now, with its old code. */
  isOutdated: boolean
  isTaken: boolean
  /** It has answers and every one is read, so settling the read ones settles it. */
  isSettleable: boolean
  stand: ThreadStand
  section: ThreadSection
  /** The layers it is read in, from 1; empty on a branch with no layers. */
  layers: number[]
  /** The address of the first of them (`2.2`), as the screen names it; null in no layer. */
  layerAddress: string | null
  state: string
  unread: number
  /** What the agent says it is doing on the thread it took, until it answers. */
  doing?: { body: string; at: string } | undefined
  turns: ReviewTurn[]
}

export interface RenderedReview {
  kind: 'review'
  title: string | undefined
  branch: string
  base: { sha: string; label: string | undefined }
  head: { sha: string }
  worktree: string | null
  files: RenderedReviewFile[]
  /** Every path in the terminal's file-tree order. */
  order: string[]
  summary: string
  isLayersStale: boolean
  /** Changed lines no layer claims: the order left them out, or they came after it. */
  unclaimedLines: number
  layers: ReviewLayer[]
  tickets: ReviewTicket[]
  /** The plain layers and tickets, the M in "Layer N of M"; the unclaimed layer is not one. */
  topLevel: number
  reviewed: string[]
  /** How many files there are to review. */
  total: number
  /** Files marked reviewed whose content changed after the mark. */
  since: SinceReview[]
  threads: ReviewThread[]
  fileMarks: FileMark[]
  /** Every line comments are drawn on, with its mark, as adiff decides it. */
  lineMarks: LineMark[]
  /** `comment list`'s counts, which an adiff older than the counts does not answer. */
  threadCounts: { asked: number; unread: number } | null
  error: string | null
}

export interface SinceReview {
  path: string
  /** When the file was marked reviewed. */
  at: string
  /** The blob that was reviewed. */
  reviewed: string
  added: number
  removed: number
  places: number
  /** The reviewed version can be read back, so the change since can be shown. */
  kept: boolean
  deleted: boolean
  /** The layers whose lines changed since review, from 1. */
  layers: number[]
}

export interface ReviewStub {
  kind: 'review'
  title: string | undefined
  branch: string
  outline: ReviewOutline | null
}

export type ReviewOutline = Omit<RenderedReview, 'kind' | 'title'>

export interface RenderedMedia {
  kind: 'media'
  title: string | undefined
  shots: {
    label: string
    src: string
    alt: string
    width: number | undefined
    story: string | undefined
  }[]
}

export interface RenderedTake {
  kind: 'take'
  markdown: string
}

export interface WordSegment {
  op: 'same' | 'add' | 'del'
  text: string
}

export interface RenderedWordingRow {
  label: string | undefined
  segments: WordSegment[]
}

export interface RenderedWording {
  kind: 'wording'
  title: string | undefined
  rows: RenderedWordingRow[]
}

export interface RenderedSource {
  path: string
  start: number
  rows: RenderedRow[]
}

export interface RenderedRecording {
  kind: 'recording'
  title: string
  spec: string
  file: string
  pr: string
  worktree: string
  video: string
  poster: string | undefined
  seconds: number | null
  source: RenderedSource | null
}

export type RenderedBlock =
  | RenderedCode
  | ReviewStub
  | RenderedMedia
  | RenderedTake
  | RenderedWording
  | StoryBlock
  | RenderedRecording

export interface PointSummary {
  id: string
  num: string
  title: string
  short: string
  section: string
  domain: string
  hasOptions: boolean
}

export interface OptionView {
  value: string
  label: string
  hint: string | undefined
  recommended: boolean | undefined
  blocks: RenderedBlock[] | undefined
}

export interface PointView {
  id: string
  stamp: string
  num: string
  title: string
  section: string
  sectionTitle: string
  prose: string
  options: OptionView[]
  notePlaceholder: string | undefined
  blocks: RenderedBlock[]
}

export interface DeckSummary {
  name: string
  title: string
  points: PointSummary[]
}
