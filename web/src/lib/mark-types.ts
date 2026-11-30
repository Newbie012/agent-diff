/** A comment's mark, as adiff decides it. */
export type ThreadStand = 'gone' | 'settled' | 'filed' | 'waiting' | 'answered' | 'asked'

/** Where the review panel lists a comment, as adiff decides it. */
export type ThreadSection =
  | 'asked'
  | 'filed'
  | 'with'
  | 'answered'
  | 'movedOn'
  | 'settled'
  | 'removed'

/** How many open comments sit somewhere, and the loudest of their marks. */
export interface CommentMark {
  open: number
  stand: ThreadStand
}

/** One file's part of a layer: its lines inside the layer's spans. */
export interface LayerPart extends CommentMark {
  path: string
  added: number
  removed: number
  isRead: boolean
}

/** A file's comments drawn on its lines, as adiff counts them: a settled one is not open. */
export interface FileMark extends CommentMark {
  path: string
  settled: number
}

/** A line comments are drawn on: its loudest mark among all of them, as adiff decides it. */
export interface LineMark extends CommentMark {
  path: string
  side: 'old' | 'new'
  line: number
  settled: number
}
