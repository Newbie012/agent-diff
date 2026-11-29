import type { CommentMark, LayerPart } from './mark-types.ts'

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
