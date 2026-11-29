import type { Comment } from './live-schema.ts'
import type { RenderedRow } from './view-types.ts'

interface PlacedThread {
  root: Comment
  replies: Comment[]
  isOutdated: boolean
}

/** A picked row as adiff names it: its new line, else its old one. */
interface RowRef {
  side: 'old' | 'new'
  line: number
}

/** The first and last row a reader picked, and their code. */
interface PickedRows {
  from: RowRef
  to: RowRef
  code: string
}

const getCommentKey = (comment: Comment) => comment.key ?? comment.id

const findRow = (rows: RenderedRow[], root: Comment, revision: number) => {
  if (root.end === null) {
    return -1
  }

  if (root.revision === revision) {
    return rows.findIndex((row) => (root.side === 'new' ? row.new : row.old) === root.end)
  }

  const lastLine = root.code.split('\n').at(-1)?.trim() ?? ''

  return lastLine === '' ? -1 : rows.findIndex((row) => row.code.trim() === lastLine)
}

const placeThreads = (
  rows: RenderedRow[],
  { comments, path, revision }: { comments: Comment[]; path: string; revision: number },
) => {
  const roots = comments.filter(
    (comment) => comment.parent === null && comment.path === path && comment.revision <= revision,
  )

  const byRow = new Map<number, PlacedThread[]>()
  const loose: PlacedThread[] = []

  roots.forEach((root) => {
    const replies = comments.filter((comment) => comment.parent === root.id)
    const index = findRow(rows, root, revision)

    if (index === -1) {
      loose.push({ root, replies, isOutdated: true })

      return
    }

    byRow.set(index, [
      ...(byRow.get(index) ?? []),
      {
        root,
        replies,
        isOutdated: root.revision !== revision || root.isOutdated === true,
      },
    ])
  })

  return { byRow, loose }
}

/** The rows' threads, with the settled ones apart: the diff draws only the open ones on their lines. */
const splitSettled = (byRow: ReadonlyMap<number, PlacedThread[]>) => {
  const open = new Map<number, PlacedThread[]>()
  const settled = new Map<number, PlacedThread[]>()

  byRow.forEach((threads, index) => {
    const opened = threads.filter((thread) => thread.root.resolved !== true)
    const closed = threads.filter((thread) => thread.root.resolved === true)

    if (opened.length > 0) {
      open.set(index, opened)
    }

    if (closed.length > 0) {
      settled.set(index, closed)
    }
  })

  return { open, settled }
}

const refOf = (row: RenderedRow): RowRef | null => {
  if (row.new !== null) {
    return { side: 'new', line: row.new }
  }

  return row.old === null ? null : { side: 'old', line: row.old }
}

const isRowAt = (row: RenderedRow, ref: RowRef) => {
  const own = refOf(row)

  return own !== null && own.side === ref.side && own.line === ref.line
}

const toRefText = (ref: RowRef) => `${ref.side}:${String(ref.line)}`

/**
 * The rows a reader picked, first and last. `isNewOnly` leaves out rows with no new line, as in a
 * diff since review, whose old lines are the reviewed version's.
 */
const getPicked = (
  rows: readonly RenderedRow[],
  [from, to]: readonly [number, number],
  isNewOnly = false,
): PickedRows | null => {
  const picked = rows
    .slice(Math.min(from, to), Math.max(from, to) + 1)
    .filter((row) => row.op !== 'gap' && (!isNewOnly || row.new !== null))

  const first = picked.map((row) => refOf(row)).find((ref) => ref !== null)
  const last = picked.map((row) => refOf(row)).findLast((ref) => ref !== null)

  return first === undefined || last === undefined
    ? null
    : { from: first, to: last, code: picked.map((row) => row.code).join('\n') }
}

/** Lines on one side for what stores a range: the last row's side, from the first on that side. */
const toRange = ({ from, to }: Pick<PickedRows, 'from' | 'to'>) => ({
  side: to.side,
  start: from.side === to.side ? from.line : to.line,
  end: to.line,
})

export { getCommentKey, getPicked, isRowAt, placeThreads, splitSettled, toRange, toRefText }
export type { PickedRows, PlacedThread, RowRef }
