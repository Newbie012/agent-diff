import { getOpeners, getScopesOf } from '@/lib/scope-chain'
import type { RenderedRow } from '@/lib/view-types'

interface ScopeFile {
  rows: RenderedRow[]
  enclosedBy: number[]
}

/** What the rows say about scopes, worked out once per file's rows. */
interface Plan {
  /** The new line each row stands for: its own, else the next one's, else the last one's. */
  lines: (number | null)[]
  openers: boolean[]
  /** The first row drawn inside each scope. */
  firstRows: Map<number, number>
}

const plans = new WeakMap<RenderedRow[], Plan>()

const isDrawn = (row: RenderedRow) => row.op !== 'gap' && row.others === undefined

const getLines = (rows: RenderedRow[]) => {
  const lines: (number | null)[] = Array.from({ length: rows.length }, () => null)
  let next: number | null = null

  for (let at = rows.length - 1; at >= 0; at -= 1) {
    next = rows[at]?.new ?? next
    lines[at] = next
  }

  const last = rows.findLast((row) => row.new !== null)?.new ?? null

  return lines.map((line) => line ?? last)
}

const getFirstRows = (file: ScopeFile, openers: Set<number>) => {
  const firstRows = new Map<number, number>()

  file.rows.forEach((row, at) => {
    if (row.new === null || !isDrawn(row)) {
      return
    }

    getScopesOf(file.enclosedBy, openers, row.new).forEach((scope) => {
      if (!firstRows.has(scope)) {
        firstRows.set(scope, at)
      }
    })
  })

  return firstRows
}

const getPlan = (file: ScopeFile): Plan => {
  const known = plans.get(file.rows)

  if (known !== undefined) {
    return known
  }

  const openers = getOpeners(file.enclosedBy)

  const plan = {
    lines: getLines(file.rows),
    openers: file.rows.map((row) => row.new !== null && openers.has(row.new)),
    firstRows: getFirstRows(file, openers),
  }

  plans.set(file.rows, plan)

  return plan
}

export { getPlan }

export type { Plan, ScopeFile }
