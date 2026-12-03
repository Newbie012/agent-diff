/**
 * A stacked layer's range: the commit it ends at (`ref`, resolved to `at`) and the one it starts
 * from (`parent`, resolved to `from`). Its diff is `from..at`, not the branch's.
 */
export interface LayerRange {
  /** The name the layer keeps across rewrites: its ref as written, a chain's branch. */
  key: string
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

export interface LayerGroup {
  title: string
  note?: string | undefined
  files: string[]
}
