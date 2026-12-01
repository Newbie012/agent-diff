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
  /** In a partly read file of a stacked layer, a row of a block already read: drawn faint. */
  read?: boolean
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
  /**
   * The page's own: these rows are of an older version than the outline's, kept on screen while
   * the new ones are read, and `isFailing` once reading them has failed several times.
   */
  olderRows?: { isFailing: boolean }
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

/**
 * A stacked layer's range: the commit it ends at (`ref`, resolved to `at`) and the one it starts
 * from (`parent`, resolved to `from`). Its diff is `from..at`, not the branch's.
 */
export interface LayerRange {
  ref: string
  parent: string
  at: string
  from: string
}

/** A layer whose ref resolves to another commit than the one the order recorded. */
export interface MovedLayer {
  address: string
  title: string
  ref: string
  was: string
  now: string
}

/** The stack's last ref, and the branch's head it stops short of. */
export interface StackEnd {
  ref: string
  at: string
  head: string
}

export interface SinceChanges {
  imports: number
  renamed: { from: string; to: string }[]
  other: number
}

/** A file of a stacked layer some of whose blocks are read: how many, and the lines they hold. */
export interface LayerPartly {
  path: string
  read: number
  total: number
  lines: { new: number[]; old: number[] }
}

export interface ReviewLayer extends CommentMark {
  /** The number the screen shows, as adiff gives it: `3`, or `2.2` for a sublayer. */
  address: string
  /** A sublayer's ticket by its number, and its place under it from 1; null for others. */
  ticket: number | null
  sublayer: number | null
  /** In a stack, the commits the layer's own diff runs between; null for a slice of the branch. */
  range: LayerRange | null
  title: string
  note: string
  /** The note in pieces, in the order the agent wrote them. */
  prose: LayerProse[]
  files: string[]
  /** The lines the layer explains: new-file lines, or old ones for a removed line. */
  spans: LayerSpan[]
  read: string[]
  /** In a stack, the files adiff reads as partly read, with their new blocks still to read. */
  partly: LayerPartly[]
  /** In a stack, the files read before that changed since, each from the version read. */
  since: SinceReview[]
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

/** A layer that holds sublayers; every count is adiff's rollup of them, never the page's. */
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
  /** Written in a stacked layer: the commit that layer ended at then; null otherwise. */
  layerAt: string | null
  /** The lines it was written on in that layer's own diff, which `start` and `end` are not. */
  layerLines: { side: 'old' | 'new'; start: number; end: number } | null
  state: string
  unread: number
  /** What the agent says it is doing on the thread it took, until it answers. */
  doing?: { body: string; at: string } | undefined
  turns: ReviewTurn[]
}

export interface StackProgress {
  read: number
  total: number
}

export interface RenderedReview {
  branch: string
  base: { sha: string; label: string | undefined }
  head: { sha: string }
  worktree: string | null
  files: RenderedReviewFile[]
  /** Every path in the terminal's file-tree order. */
  order: string[]
  summary: string
  isLayersStale: boolean
  /** In a stack, the layers whose ref moved since the order was written. */
  moved: MovedLayer[]
  /** In a stack whose last ref is not the branch's head, where it ends. */
  stackEnd: StackEnd | null
  /** Changed lines no layer claims: the order left them out, or they came after it. */
  unclaimedLines: number
  layers: ReviewLayer[]
  tickets: ReviewTicket[]
  /** The plain layers and tickets, the M in "Layer N of M"; the unclaimed layer is not one. */
  topLevel: number
  reviewed: string[]
  /** How many files there are to review. */
  total: number
  /** In a stack, `review progress`'s `stack`: one entry per file per layer, and how many are read. */
  stackProgress: StackProgress | null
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
  /** In a stack, the address of the layer it is read in, so `patch since --layer` reads it. */
  layer?: string
  /** In a stack, how many places only change imports, the names renamed, and the other places. */
  changes?: SinceChanges
}

export type ReviewOutline = RenderedReview
