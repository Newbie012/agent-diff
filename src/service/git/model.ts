export type Worktree = {
  readonly path: string
  readonly branch: string
  readonly head: string
  readonly base: string
  readonly detached: boolean
  readonly own: boolean
}

export type DiffStat = {
  readonly files: number
  readonly added: number
  readonly removed: number
}

export type Version = {
  readonly path: string
  readonly blob: string
}

export type Pair = {
  readonly from: string
  readonly to: string
}
