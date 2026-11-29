import type { Numbered, Row } from './diff-types.ts'
import { isBlank, norm } from './line-match.ts'
import { getOpcodes } from './sequence-matcher.ts'
import type { Opcode } from './sequence-matcher.ts'

const CONTEXT = 3

type Side = 'old' | 'new'

interface ContextInput {
  rows: Row[]
  lines: string[]
  hasOld: boolean
}

interface Edge {
  row: Row
  number: number
  known: Set<number>
}

interface GapState {
  result: Row[]
  old: number | null
  new: number | null
}

const getRange = (start: number, end: number) =>
  Array.from({ length: Math.max(0, end - start) }, (_, index) => start + index)

const getSide = (row: Row, side: Side) => (side === 'old' ? row[1] : row[2])

const getAbove = ({ lines, hasOld }: ContextInput, first: Edge): Row[] =>
  getRange(Math.max(1, first.number - CONTEXT), first.number)
    .filter((number) => !first.known.has(number))
    .map((number) => {
      const newNumber =
        first.row[2] === null || first.row[2] === 0
          ? number
          : first.row[2] - (first.number - number)

      return [' ', hasOld ? number : null, newNumber, lines[number - 1] ?? '']
    })

const getHighestNew = (rows: Row[]) =>
  rows.reduce<number | null>(
    (highest, row) => (row[2] === null ? highest : Math.max(highest ?? row[2], row[2])),
    null,
  )

const getBelow = ({ rows, lines, hasOld }: ContextInput, first: Edge, last: Edge): Row[] => {
  const lastNew = getHighestNew(rows)
  const start = hasOld ? last.number + 1 : first.number
  const end = Math.min(lines.length, start + CONTEXT - 1)

  return getRange(start, end + 1)
    .map((number, offset) => ({ number, offset }))
    .filter(({ number }) => !(hasOld && last.known.has(number)))
    .map(({ number, offset }) => [
      ' ',
      hasOld ? number : null,
      lastNew === null || lastNew === 0 ? number : lastNew + offset + 1,
      lines[number - 1] ?? '',
    ])
}

const dropLeadingBlank = (rows: Row[]) => {
  const first = rows.findIndex((row) => !isBlank(row[3]))

  return first === -1 ? [] : rows.slice(first)
}

const dropTrailingBlank = (rows: Row[]) =>
  rows.slice(0, rows.findLastIndex((row) => !isBlank(row[3])) + 1)

const withContext = (input: ContextInput) => {
  const side: Side = input.hasOld ? 'old' : 'new'
  const numbered = input.rows.filter((row) => getSide(row, side) !== null)
  const [firstRow] = numbered
  const lastRow = numbered.at(-1)

  if (input.lines.length === 0 || !firstRow || !lastRow) {
    return input.rows
  }

  const known = new Set(numbered.map((row) => getSide(row, side) ?? 0))
  const first = { row: firstRow, number: getSide(firstRow, side) ?? 0, known }
  const last = { row: lastRow, number: getSide(lastRow, side) ?? 0, known }

  return [
    ...dropLeadingBlank(getAbove(input, first)),
    ...input.rows,
    ...dropTrailingBlank(getBelow(input, first, last)),
  ]
}

const hasJumped = (row: Row, state: GapState) => {
  if (row[1] !== null) {
    return state.old !== null && row[1] - state.old > 1
  }

  const previous = state.result.at(-1)

  return (
    previous !== undefined &&
    previous[0] !== '-' &&
    row[2] !== null &&
    state.new !== null &&
    row[2] - state.new > 1
  )
}

const withGaps = (rows: Row[]) =>
  rows.reduce<GapState>(
    (state, row) => ({
      result: [
        ...state.result,
        ...(state.result.length > 0 && hasJumped(row, state)
          ? [['~', null, null, ''] as const]
          : []),
        row,
      ],
      old: row[1] ?? state.old,
      new: row[2] ?? state.new,
    }),
    { result: [], old: null, new: null },
  ).result

const splitRuns = (rows: readonly Numbered[]) => {
  const runs = rows.reduce<Numbered[][]>((found, row) => {
    const current = found.at(-1)
    const lastNumber = current?.at(-1)?.[0] ?? null
    const isBreak = row[0] !== null && lastNumber !== null && row[0] - lastNumber > 1

    if (current === undefined || isBreak) {
      found.push([row])

      return found
    }

    current.push(row)

    return found
  }, [])

  return runs.length > 0 ? runs : [[]]
}

const toRunRows = (removed: readonly Numbered[], added: readonly Numbered[]) => {
  const rows = removed.map(([number, line]): Row => ['-', number, null, line])

  rows.push(...added.map(([number, line]): Row => ['+', null, number, line]))

  return rows
}

const getChangedRows = (removedRows: readonly Numbered[], addedRows: readonly Numbered[]) => {
  const splitRemoved = splitRuns(removedRows)
  const splitAdded = splitRuns(addedRows)
  const isPaired = splitRemoved.length === splitAdded.length
  const removed = isPaired ? splitRemoved : [removedRows]
  const added = isPaired ? splitAdded : [addedRows]

  return removed
    .slice(0, Math.min(removed.length, added.length))
    .flatMap((run, index) => toRunRows(run, added[index] ?? []))
}

const toOpcodeRows = (
  opcode: Opcode,
  oldRows: readonly Numbered[],
  newRows: readonly Numbered[],
) => {
  const [tag, oldStart, oldEnd, newStart, newEnd] = opcode

  if (tag !== 'equal') {
    return getChangedRows(oldRows.slice(oldStart, oldEnd), newRows.slice(newStart, newEnd))
  }

  return oldRows.slice(oldStart, oldEnd).map(([oldNumber], index): Row => {
    const [newNumber, line] = newRows[newStart + index] ?? [null, '']

    return [' ', oldNumber, newNumber, line]
  })
}

const diffSection = (oldRows: readonly Numbered[], newRows: readonly Numbered[]) =>
  getOpcodes(
    oldRows.map(([, line]) => norm(line)),
    newRows.map(([, line]) => norm(line)),
  ).flatMap((opcode) => toOpcodeRows(opcode, oldRows, newRows))

export { diffSection, withContext, withGaps }
