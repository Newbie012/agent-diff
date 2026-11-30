import {
  GAP,
  getLayerClaim,
  getRunLine,
  isChange,
  isOther,
  NO_RUNS,
  pushRow,
} from './review-layer-runs.ts'
import type { LayerClaim, Runs } from './review-layer-runs.ts'
import { getLayerAt } from './review-tree.ts'
import type { RenderedRow, ReviewLayer } from './view-types.ts'

const DEFAULT_CONTEXT = 3
const MORE_CONTEXT = 10
const MUCH_CONTEXT = 25
const MOST_CONTEXT = 60

const CONTEXT_STEPS = [DEFAULT_CONTEXT, MORE_CONTEXT, MUCH_CONTEXT, MOST_CONTEXT] as const

type Context = number | 'whole'

/** Lines of the new file the reviewer opened out of a fold, each range first to last. */
type Opened = readonly (readonly [number, number])[]

const NOTHING_OPENED: Opened = []

const isOpenedIn = (opened: Opened, row: RenderedRow) =>
  row.op === 'ctx' &&
  row.new !== null &&
  opened.some(([first, last]) => row.new !== null && row.new >= first && row.new <= last)

/** One pass each way: a row is kept when a shown change sits within `context` rows of it. */
const getKept = (
  rows: RenderedRow[],
  { context, isShown }: { context: number; isShown: (row: RenderedRow) => boolean },
) => {
  const kept = rows.map(() => false)
  let lastChange = -Infinity

  rows.forEach((row, index) => {
    lastChange = isShown(row) ? index : lastChange
    kept[index] = index - lastChange <= context
  })

  let nextChange = Infinity

  for (let index = rows.length - 1; index >= 0; index -= 1) {
    nextChange = isShown(rows[index] ?? GAP) ? index : nextChange
    kept[index] = kept[index] === true || nextChange - index <= context
  }

  return kept
}

const getFold = (folded: RenderedRow[], place: { isTop: boolean; isBottom: boolean }) => {
  const first = folded[0]?.new
  const last = folded.at(-1)?.new

  return first === null || first === undefined || last === null || last === undefined
    ? GAP
    : { ...GAP, fold: { first, last, count: folded.length, ...place } }
}

const getGap = (
  folded: RenderedRow[],
  { claim, isTop, isBottom }: { claim: LayerClaim | undefined; isTop: boolean; isBottom: boolean },
): RenderedRow => {
  const changed = folded.filter((row) => isChange(row))
  const [first] = changed

  if (first === undefined) {
    return getFold(folded, { isTop, isBottom })
  }

  return claim === undefined ? GAP : getRunLine(changed, claim, false)
}

interface TrimOptions {
  context: number
  claim: LayerClaim | undefined
  opened: Opened
}

/**
 * Every run of rows the context leaves out becomes one fold row, at the top and the bottom of the
 * file too, as the terminal draws them. Opened lines stay out of the folds.
 */
const trimWith = (rows: RenderedRow[], { context, claim, opened }: TrimOptions): RenderedRow[] => {
  const kept = getKept(rows, { context, isShown: (row) => isChange(row) && !isOther(claim, row) })
  const trimmed: RenderedRow[] = []
  let folded: RenderedRow[] = []

  const fold = (isBottom: boolean) => {
    trimmed.push(getGap(folded, { claim, isTop: trimmed.length === 0, isBottom }))
    folded = []
  }

  rows.forEach((row, index) => {
    if ((kept[index] !== true && !isOpenedIn(opened, row)) || isOther(claim, row)) {
      folded.push(row)

      return
    }

    if (folded.length > 0) {
      fold(false)
    }

    pushRow(trimmed, { row, rows, claim })
  })

  if (folded.length > 0) {
    fold(true)
  }

  return trimmed
}

/** The same rows trimmed to the same context and layer come back as the same array. */
const trimmedOf = new WeakMap<RenderedRow[], Map<string, RenderedRow[]>>()

/**
 * `whole` keeps every unchanged line. More context never changes which changes show: in the
 * layers rail the other layers' changes still fold, at every context, as the terminal does.
 */
const trimRendered = (
  rows: RenderedRow[],
  context: Context,
  { claim, opened = NOTHING_OPENED }: { claim?: LayerClaim | undefined; opened?: Opened } = {},
): RenderedRow[] => {
  if (context === 'whole' && claim === undefined) {
    return rows
  }

  const lines = context === 'whole' ? Infinity : context
  const known = trimmedOf.get(rows) ?? new Map<string, RenderedRow[]>()
  const key = `${String(context)}|${claim?.key ?? ''}|${opened.flat().join(',')}`
  const trimmed = known.get(key) ?? trimWith(rows, { context: lines, claim, opened })

  known.set(key, trimmed)
  trimmedOf.set(rows, known)

  return trimmed
}

/** A file's rows as the diff shows them: trimmed, and in the layers rail to the cursor's layer. */
interface ShownOptions {
  context: Context
  layers: ReviewLayer[]
  cursor: string | null
  opened: Opened
  /** Runs of other layers' lines opened in place, and whether every such run shows. */
  runs?: Runs
  isAllShown?: boolean
}

const trimShown = (
  file: { path: string; rows: RenderedRow[] },
  { context, layers, cursor, opened, runs = NO_RUNS, isAllShown = false }: ShownOptions,
) => {
  const index = cursor === null ? null : getLayerAt(cursor)

  const claim =
    index === null ? undefined : getLayerClaim(layers, { index, rows: file.rows, runs, isAllShown })

  return trimRendered(file.rows, context, { claim, opened })
}

/** How many lines `l` opens of a fold at a time, as the terminal does. */
const FOLD_STEP = 10

/**
 * The lines `l` opens of the fold under the cursor: the whole fold when it is short, else the next
 * ten after the code above it, or before the code below a fold at the top of the file.
 */
const getStepOpened = (row: RenderedRow | undefined): readonly [number, number] | null => {
  const fold = row?.fold

  if (fold === undefined) {
    return null
  }

  if (fold.count <= FOLD_STEP) {
    return [fold.first, fold.last]
  }

  return fold.isTop
    ? [fold.last - FOLD_STEP + 1, fold.last]
    : [fold.first, fold.first + FOLD_STEP - 1]
}

/** The opened lines of each file, with one more range opened in `path`. */
const withOpened = (
  opened: Readonly<Record<string, Opened>>,
  { path, range }: { path: string; range: readonly [number, number] },
) => ({ ...opened, [path]: [...(opened[path] ?? NOTHING_OPENED), range] })

const stepContext = (context: Context, offset: number): Context => {
  const steps: Context[] = [...CONTEXT_STEPS, 'whole']
  const at = Math.max(0, steps.indexOf(context))

  return steps[Math.min(steps.length - 1, Math.max(0, at + offset))] ?? context
}

export { DEFAULT_CONTEXT, getStepOpened, stepContext, trimRendered, trimShown, withOpened }

export type { Context, Opened }
