import type { RenderedRow } from './view-types.ts'

/** A row the cursor stops on: a line of code, or a fold of another layer's lines that `l` opens. */
const isLine = (row: RenderedRow | undefined) =>
  row !== undefined && (row.op !== 'gap' || row.others !== undefined)

const isChange = (row: RenderedRow | undefined) => row?.op === 'add' || row?.op === 'del'

const clampRow = (rows: RenderedRow[], row: number) =>
  Math.min(Math.max(0, row), Math.max(0, rows.length - 1))

const moveRow = (rows: RenderedRow[], row: number, offset: number) => {
  let next = clampRow(rows, row + offset)

  while (!isLine(rows[next]) && next > 0 && next < rows.length - 1) {
    next += Math.sign(offset)
  }

  return clampRow(rows, next)
}

const isChangeStart = (rows: RenderedRow[], at: number) =>
  isChange(rows[at]) && !isChange(rows[at - 1])

const nextChange = (rows: RenderedRow[], row: number, way: 1 | -1) => {
  for (let at = row + way; at >= 0 && at < rows.length; at += way) {
    if (isChangeStart(rows, at)) {
      return at
    }
  }

  return row
}

const nextOf = (marks: number[], row: number, way: 1 | -1) => {
  const ahead =
    way === 1 ? marks.filter((at) => at > row) : marks.filter((at) => at < row).toReversed()

  return ahead[0] ?? row
}

const changeAround = (rows: RenderedRow[], row: number): readonly [number, number] => {
  if (!isChange(rows[row])) {
    return [row, row]
  }

  let from = row
  let to = row

  while (isChange(rows[from - 1])) {
    from -= 1
  }

  while (isChange(rows[to + 1])) {
    to += 1
  }

  return [from, to]
}

export { changeAround, clampRow, moveRow, nextChange, nextOf }
