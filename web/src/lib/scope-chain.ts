import type { RenderedRow } from './view-types.ts'

const SCOPE_MAX = 4
const MIN_KEPT = 2

interface ScopeLine {
  line: number
  depth: number
  isElided: boolean
}

const getNewLineAt = (rows: readonly Pick<RenderedRow, 'new'>[], index: number) => {
  const ahead = rows.slice(index).find((row) => row.new !== null)

  if (ahead !== undefined) {
    return ahead.new
  }

  return rows.slice(0, index).findLast((row) => row.new !== null)?.new ?? null
}

const getEnclosing = (enclosedBy: readonly number[], line: number) => {
  const chain: number[] = []

  if (line <= 1 || line > enclosedBy.length) {
    return chain
  }

  for (let at = enclosedBy[line - 1] ?? 0; at > 0; at = enclosedBy[at - 1] ?? 0) {
    chain.unshift(at)
  }

  return chain
}

const toScopeLines = (chain: number[], max: number): ScopeLine[] => {
  const all = chain.map((line, depth) => ({ line, depth, isElided: false }))

  if (all.length <= max || max < MIN_KEPT) {
    return all.slice(0, max)
  }

  const [outer] = all

  return outer === undefined
    ? []
    : [{ ...outer, isElided: true }, ...all.slice(all.length - (max - 1))]
}

const getScopeLines = (enclosedBy: readonly number[], line: number | null, max = SCOPE_MAX) =>
  line === null ? [] : toScopeLines(getEnclosing(enclosedBy, line), max)

const isWithin = (enclosedBy: readonly number[], line: number, scope: number) => {
  if (line === scope) {
    return true
  }

  for (let at = enclosedBy[line - 1] ?? 0; at > 0; at = enclosedBy[at - 1] ?? 0) {
    if (at === scope) {
      return true
    }
  }

  return false
}

const getOpeners = (enclosedBy: readonly number[]) => new Set(enclosedBy.filter((line) => line > 0))

const getScopesOf = (enclosedBy: readonly number[], openers: Set<number>, line: number) =>
  openers.has(line) ? [...getEnclosing(enclosedBy, line), line] : getEnclosing(enclosedBy, line)

export {
  getEnclosing,
  getNewLineAt,
  getOpeners,
  getScopeLines,
  getScopesOf,
  isWithin,
  SCOPE_MAX,
  toScopeLines,
}

export type { ScopeLine }
