type Op = ' ' | '-' | '+' | '~'

type Row = readonly [Op, number | null, number | null, string]

type Numbered = readonly [number | null, string]

interface Header {
  path: string
  sha: string | null
  proposed: boolean
  abs: string | null
  root: string
}

type Resolved = readonly [Header, Numbered[]]

interface FileDiff {
  path: string
  oldSha: string | null
  newSha: string | null
  proposed: boolean
  oldAbs: string | null
  oldRoot: string | null
  newAbs: string | null
  newRoot: string | null
  isNew: boolean
  source: string[]
  rows: Row[]
}

interface Repo {
  root: string
  worktrees: Record<string, string>
}

export type { FileDiff, Header, Numbered, Op, Repo, Resolved, Row }
