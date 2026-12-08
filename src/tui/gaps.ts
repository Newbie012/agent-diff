import { Option } from "effect"
import { REMAINDER_TITLE, holdsRow, placedPatch, quietRows, type Span as Span2 } from "../domain/layers/index.ts"
import type { Hunk, Patch, Row } from "../domain/patch/index.ts"
import type { TuiState } from "./state.ts"

export const GAP_CHUNK = 10

export type Gap = {
  readonly index: number
  readonly hidden: number
  readonly row: number
}

export type Shown = {
  readonly patch: Patch
  readonly gaps: ReadonlyArray<Gap>
  readonly quiet: ReadonlySet<number>
}

export type Reveal = {
  readonly file: string
  readonly gap: number
  readonly lines: number
}

type Span = { readonly lo: number; readonly hi: number }

type Build = {
  readonly base: Patch
  readonly full: Patch | undefined
  readonly spans: ReadonlyArray<Span>
  readonly reveals: ReadonlyArray<Reveal>
  readonly claim: Claim | undefined
  readonly read: ReadonlySet<unknown>
}

type Claim = {
  readonly mine: (row: Row) => boolean
  readonly said: (row: Row) => string
  readonly holds: (hunk: Hunk) => boolean
}

type Made = {
  readonly rows: Array<Row>
  readonly hunks: Array<Hunk>
  readonly gaps: Array<Gap>
  readonly quiet: Set<number>
}

const sourceLength = (source: ReadonlyArray<string>): number =>
  source.at(-1)?.trim() === "" ? source.length - 1 : source.length

const markerText = (hidden: number): string => {
  const said = `⋯ ${hidden} ${hidden === 1 ? "line" : "lines"} hidden`
  return hidden <= GAP_CHUNK ? `${said} · l opens them` : `${said} · l opens ${GAP_CHUNK}, F opens all`
}

const lastNewLine = (patch: Patch): number => {
  const found = patch.rows.findLast((row) => Option.isSome(row.newLine))
  return found === undefined ? 0 : Option.getOrElse(found.newLine, () => 0)
}

const spansOf = (patch: Patch, total: number): ReadonlyArray<Span> => {
  const leading: Span = { lo: 1, hi: (patch.hunks[0]?.newStart ?? 1) - 1 }
  const between = patch.hunks
    .slice(1)
    .map((hunk): Span => ({ lo: hunk.newStart - hunk.skipped, hi: hunk.newStart - 1 }))
  const trailing: Span = { lo: lastNewLine(patch) + 1, hi: total }
  return [leading, ...between, trailing]
}

const linesFrom = (build: Build, from: number, to: number): ReadonlyArray<Row> =>
  build.full === undefined || to < from
    ? []
    : build.full.rows.filter((row) =>
        Option.match(row.newLine, {
          onNone: () => false,
          onSome: (line) => line >= from && line <= to,
        }),
      )

const push = (made: Made, row: Omit<Row, "index">): void => {
  made.rows.push({ ...row, index: made.rows.length })
}

const markGap = (made: Made, index: number, hidden: number): void => {
  made.gaps.push({ index, hidden, row: made.rows.length })
  push(made, {
    kind: "context",
    oldLine: Option.none(),
    newLine: Option.none(),
    text: markerText(hidden),
  })
}

const openOf = (build: Build, index: number, count: number): number => {
  if (build.full === undefined) return 0
  const asked = build.reveals.find((entry) => entry.gap === index)?.lines ?? 0
  return Math.min(count, Math.max(0, asked))
}

const countOf = (span: Span): number => Math.max(0, span.hi - span.lo + 1)

const openAbove = (made: Made, build: Build, index: number): number => {
  const span = build.spans[index]
  if (span === undefined) return 0
  const count = countOf(span)
  const open = openOf(build, index, count)
  const left = count - open
  if (left > 0) markGap(made, index, left)
  for (const row of linesFrom(build, span.hi - open + 1, span.hi)) push(made, row)
  return left
}

const openBelow = (made: Made, build: Build): void => {
  const index = build.base.hunks.length
  const span = build.spans[index]
  if (span === undefined) return
  const count = countOf(span)
  const open = openOf(build, index, count)
  for (const row of linesFrom(build, span.lo, span.lo + open - 1)) push(made, row)
  if (count - open > 0) markGap(made, index, count - open)
}

const elsewhereText = (lines: number, said: string): string =>
  `⋯ ${lines} changed ${lines === 1 ? "line" : "lines"} · ${said}`

const markElsewhere = (made: Made, lines: number, said: string): void => {
  push(made, {
    kind: "context",
    oldLine: Option.none(),
    newLine: Option.none(),
    text: elsewhereText(lines, said),
  })
}

type Run = { readonly lines: number; readonly said: string }

const flushed = (made: Made, run: Run | undefined): undefined => {
  if (run !== undefined) markElsewhere(made, run.lines, run.said)
  return undefined
}

const stays = (row: Row, claim: Claim, quiet: ReadonlySet<Row>): boolean =>
  row.kind === "context" || claim.mine(row) || quiet.has(row)

const keep = (made: Made, row: Row, quiet: ReadonlySet<unknown>): void => {
  if (quiet.has(row)) made.quiet.add(made.rows.length)
  push(made, row)
}

const someRows = (made: Made, hunk: Hunk, claim: Claim): void => {
  const quiet = quietRows(hunk, claim.mine)
  let run: Run | undefined
  for (const row of hunk.rows) {
    if (stays(row, claim, quiet)) {
      run = flushed(made, run)
      keep(made, row, quiet)
      continue
    }
    run = { lines: (run?.lines ?? 0) + 1, said: run?.said ?? claim.said(row) }
  }
  flushed(made, run)
}

const changedIn = (hunk: Hunk): number =>
  hunk.rows.filter((row) => row.kind !== "context").length

const firstChanged = (hunk: Hunk): Row | undefined =>
  hunk.rows.find((row) => row.kind !== "context")

const makeRows = (build: Build): Made => {
  const made: Made = { rows: [], hunks: [], gaps: [], quiet: new Set() }
  for (const [index, hunk] of build.base.hunks.entries()) {
    const left = openAbove(made, build, index)
    const claim = build.claim
    const gone = firstChanged(hunk)
    if (claim !== undefined && gone !== undefined && !claim.holds(hunk)) {
      markElsewhere(made, changedIn(hunk), claim.said(gone))
      continue
    }
    const startRow = made.rows.length
    if (claim === undefined) for (const row of hunk.rows) keep(made, row, build.read)
    else someRows(made, hunk, claim)
    made.hunks.push({
      ...hunk,
      startRow,
      rows: made.rows.slice(startRow),
      skipped: index === 0 ? 0 : left,
    })
  }
  openBelow(made, build)
  return made
}

const compose = (build: Build): Shown => {
  const made = makeRows(build)
  return {
    patch: { ...build.base, rows: made.rows, hunks: made.hunks },
    gaps: made.gaps,
    quiet: made.quiet,
  }
}

const cache = new WeakMap<Patch, Map<string, Shown>>()

const keyOf = (
  total: number,
  full: Patch | undefined,
  reveals: ReadonlyArray<Reveal>,
  spans: ReadonlyArray<Span2>,
): string =>
  [
    total,
    full === undefined ? 0 : full.rows.length,
    reveals.map((entry) => `${entry.gap}-${entry.lines}`).join(","),
    spans.map((span) => `${span.side ?? "new"}${span.start}-${span.end}`).join(","),
  ].join(":")

const saidOf = (state: TuiState, at: number): string => {
  if (at === -1) return "no layer claims them"
  const layer = state.layers[at]
  if (layer === undefined || layer.title === REMAINDER_TITLE) return "no layer claims them"
  return `layer ${layer.address} explains them`
}

const spansFor = (state: TuiState, path: string): ReadonlyArray<Span2> =>
  (state.layers[state.layerIndex]?.spans ?? []).filter((span) => span.path === path)

const readsOwnDiff = (state: TuiState): boolean =>
  state.stack.length > 0 && state.layers[state.layerIndex]?.at !== undefined

const readsWholeDiff = (state: TuiState): boolean =>
  readsOwnDiff(state) && state.layers[state.layerIndex]?.sliced !== true

const claimants = (state: TuiState): ReadonlyArray<ReadonlyArray<Span2>> => {
  const open = state.layers[state.layerIndex]
  if (open?.sliced !== true) return state.layers.map((one) => one.spans)
  return state.layers.map((one) => (one.sliced === true && one.key === open.key ? one.spans : []))
}

const claimOf = (state: TuiState, base: Patch): Claim | undefined => {
  if (state.rail !== "layers" || state.layers.length === 0) return undefined
  if (state.layers[state.layerIndex] === undefined || readsWholeDiff(state)) return undefined
  const mineSpans = spansFor(state, base.path)
  const places = placedPatch(base)
  const mine = (row: Row): boolean => {
    const placed = places.get(row)
    return placed !== undefined && holdsRow(mineSpans, base.path, placed)
  }
  const said = (row: Row): string => {
    const placed = places.get(row)
    if (placed === undefined) return "no layer claims them"
    return saidOf(
      state,
      claimants(state).findIndex((spans) => holdsRow(spans, base.path, placed)),
    )
  }
  const holds = (hunk: Hunk): boolean => hunk.rows.some((row) => row.kind !== "context" && mine(row))
  return base.hunks.every(holds) && base.hunks.every((hunk) => hunk.rows.every((row) => row.kind === "context" || mine(row)))
    ? undefined
    : { mine, said, holds }
}

const isReadRow = (row: Row, lines: { readonly new: ReadonlyArray<number>; readonly old: ReadonlyArray<number> }) => {
  if (row.kind === "added") return Option.exists(row.newLine, (line) => lines.new.includes(line))
  if (row.kind === "removed") return Option.exists(row.oldLine, (line) => lines.old.includes(line))
  return false
}

const readRowsOf = (state: TuiState, base: Patch): ReadonlySet<unknown> => {
  if (!readsOwnDiff(state)) return new Set()
  const partly = (state.rangePartly[state.layerIndex] ?? []).find((one) => one.path === base.path)
  return partly === undefined ? new Set() : new Set(base.rows.filter((row) => isReadRow(row, partly.lines)))
}

export const shownOf = (state: TuiState): Shown | undefined => {
  const base = state.patches[state.patchIndex]
  if (base === undefined) return undefined
  const full = state.full.find((patch) => patch.path === base.path && patch.blob === base.blob)
  const total = sourceLength(state.source)
  const reveals = state.revealed.filter((entry) => entry.file === base.path)
  const claim = claimOf(state, base)
  const read = readRowsOf(state, base)
  const key = `${keyOf(total, full, reveals, claim === undefined ? [] : spansFor(state, base.path))}:${read.size}`
  const known = cache.get(base)
  const found = known?.get(key)
  if (found !== undefined) return found
  const made = compose({ base, full, spans: spansOf(base, total), reveals, claim, read })
  const map = known ?? new Map<string, Shown>()
  map.set(key, made)
  cache.set(base, map)
  return made
}

export const gapAtRow = (state: TuiState, row: number): Gap | undefined =>
  shownOf(state)?.gaps.find((gap) => gap.row === row)

export const gapNumbered = (state: TuiState, index: number): Gap | undefined =>
  shownOf(state)?.gaps.find((gap) => gap.index === index)

export const gapRowSet = (shown: Shown): ReadonlySet<number> =>
  new Set(shown.gaps.map((gap) => gap.row))
