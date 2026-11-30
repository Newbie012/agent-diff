import type { QuietMark, RenderedRow, ReviewLayer } from './view-types.ts'

/** Runs of another layer's lines the reviewer opened out of their fold, each first to last line. */
type Runs = readonly (readonly [number, number])[]

const NO_RUNS: Runs = []

const GAP: RenderedRow = { op: 'gap', old: null, new: null, code: '', html: '' }

const isChange = (row: RenderedRow) => row.op === 'add' || row.op === 'del'

/** A row's line in the new file, or in the old one for a removed row. */
const getLineAt = (row: RenderedRow | undefined) => row?.new ?? row?.old ?? 0

const isWithin = (range: readonly [number, number], row: RenderedRow) => {
  const line = getLineAt(row)

  return row.op !== 'gap' && line >= range[0] && line <= range[1]
}

/**
 * What the selected layer explains in a file other layers share, as the terminal's layers rail
 * reads it: the layer's changes show, and the rest fold into a line that says who explains them.
 */
interface LayerClaim {
  key: string
  isMine: (row: RenderedRow) => boolean
  /** Whether the row stays in place, quiet: adiff says so, or every other layer's lines show. */
  isQuiet: (row: RenderedRow) => boolean
  /** The run the reviewer opened that holds the row, if any. */
  runOf: (row: RenderedRow) => readonly [number, number] | undefined
  said: (row: RenderedRow) => string
  quietOf: (row: RenderedRow) => QuietMark
}

const getExplainer = (layers: ReviewLayer[], row: RenderedRow) => {
  const [first] = row.layers ?? []
  const found = first === undefined ? undefined : layers[first - 1]

  return found === undefined || found.isRemainder || first === undefined
    ? null
    : { layer: found.address, title: found.title }
}

interface ClaimOptions {
  index: number
  rows: RenderedRow[]
  runs?: Runs
  isAllShown?: boolean
}

/**
 * The open layer's claim on a file: its rows are those adiff tags with the layer. A hidden row
 * names the first layer adiff tags it with, unless that is none or the unclaimed one.
 */
const getLayerClaim = (
  layers: ReviewLayer[],
  { index, rows, runs = NO_RUNS, isAllShown = false }: ClaimOptions,
): LayerClaim | undefined => {
  const isMine = (row: RenderedRow) => row.layers?.includes(index + 1) === true

  if (!rows.some((row) => isMine(row)) || rows.every((row) => !isChange(row) || isMine(row))) {
    return undefined
  }

  const isQuiet = (row: RenderedRow) =>
    isChange(row) && !isMine(row) && (isAllShown || row.quietIn?.includes(index + 1) === true)

  const said = (row: RenderedRow) => {
    const explainer = getExplainer(layers, row)

    return explainer === null ? 'that no layer claims' : `from layer ${explainer.layer}`
  }

  const quietOf = (row: RenderedRow): QuietMark => {
    const explainer = getExplainer(layers, row)

    return {
      layer: explainer?.layer ?? null,
      title: explainer?.title ?? 'No layer claims these lines',
      place: 'one',
    }
  }

  return {
    key: `${String(index)}|${isAllShown ? 'all' : runs.flat().join(',')}`,
    isMine,
    isQuiet,
    runOf: (row) => runs.find((range) => isWithin(range, row)),
    said,
    quietOf,
  }
}

/** A changed row another layer explains, folded away while the open layer reads. */
const isOther = (claim: LayerClaim | undefined, row: RenderedRow) =>
  claim !== undefined &&
  isChange(row) &&
  !claim.isMine(row) &&
  !claim.isQuiet(row) &&
  claim.runOf(row) === undefined

/** The line a fold of another layer's lines shows, closed, or open above the lines it opened. */
const getRunLine = (changed: RenderedRow[], claim: LayerClaim, isOpen: boolean): RenderedRow => {
  const [first] = changed
  const lines = changed.length === 1 ? 'line' : 'lines'
  const range = [getLineAt(first), getLineAt(changed.at(-1))] as const

  return {
    ...GAP,
    code: `${String(changed.length)} ${lines} ${first === undefined ? '' : claim.said(first)}`,
    others: { range, count: changed.length, isOpen },
  }
}

/** A row the open layer keeps quiet carries its mark, alone until the next row joins its run. */
const withQuiet = (row: RenderedRow, claim: LayerClaim | undefined): RenderedRow =>
  claim === undefined ||
  !isChange(row) ||
  claim.isMine(row) ||
  (!claim.isQuiet(row) && claim.runOf(row) === undefined)
    ? row
    : { ...row, quiet: claim.quietOf(row) }

/** The open fold's line goes above the first row of a run the reviewer opened. */
const pushRunLine = (
  trimmed: RenderedRow[],
  { row, rows, claim }: { row: RenderedRow; rows: RenderedRow[]; claim: LayerClaim },
) => {
  const run = claim.runOf(row)
  const above = trimmed.at(-1)

  if (run === undefined || (above !== undefined && claim.runOf(above) === run)) {
    return
  }

  const changed = rows.filter((one) => isChange(one) && isWithin(run, one) && !claim.isMine(one))

  trimmed.push({
    ...getRunLine(changed, claim, true),
    others: { range: run, count: changed.length, isOpen: true },
  })
}

/**
 * A quiet row joins the run above it when that run is of the same layer: the run's first row
 * names the layer and its last one ends the hairline. Under an opened fold's line, which already
 * names the layer, the first rows carry no label.
 */
const placeQuiet = (trimmed: RenderedRow[], marked: RenderedRow) => {
  const above = trimmed.at(-1)
  const { quiet } = marked

  if (
    quiet === undefined ||
    (above?.others?.isOpen !== true && above?.quiet?.layer !== quiet.layer)
  ) {
    trimmed.push(marked)

    return
  }

  if (above.quiet !== undefined) {
    const place = above.quiet.place === 'one' ? 'top' : 'mid'

    trimmed[trimmed.length - 1] = { ...above, quiet: { ...above.quiet, place } }
  }

  trimmed.push({ ...marked, quiet: { ...quiet, place: 'end' } })
}

const pushRow = (
  trimmed: RenderedRow[],
  { row, rows, claim }: { row: RenderedRow; rows: RenderedRow[]; claim: LayerClaim | undefined },
) => {
  if (claim !== undefined) {
    pushRunLine(trimmed, { row, rows, claim })
  }

  placeQuiet(trimmed, withQuiet(row, claim))
}

/** The runs of one file with `range` opened, or folded again when it was open. */
const withRun = (runs: Runs, range: readonly [number, number]): Runs =>
  runs.some(([first, last]) => first === range[0] && last === range[1])
    ? runs.filter(([first, last]) => first !== range[0] || last !== range[1])
    : [...runs, range]

/** The runs of one file with the change on `line` opened, unless an open run already holds it. */
const withLineOpened = (
  runs: Runs,
  { rows, line }: { rows: RenderedRow[]; line: number },
): Runs => {
  const row = rows.find((one) => one.new === line)

  return row === undefined || !isChange(row) || runs.some((range) => isWithin(range, row))
    ? runs
    : [...runs, [line, line]]
}

export {
  GAP,
  getLayerClaim,
  getLineAt,
  getRunLine,
  isChange,
  isOther,
  NO_RUNS,
  pushRow,
  withLineOpened,
  withRun,
}

export type { LayerClaim, Runs }
