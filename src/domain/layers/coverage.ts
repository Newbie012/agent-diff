import type { Patch } from "../patch/index.ts"
import {
  REMAINDER_TITLE,
  type Coverage,
  type LineCount,
  type Span,
  type Layer,
  type Layers,
  type LayerBlock,
  type ProseAnchor,
  type Side,
} from "./model.ts"
import { heldAt, placedHunk, sideOf, type Placed } from "./side.ts"

type CodeBlock = Extract<LayerBlock, { kind: "code" }>

type ProseBlock = Extract<LayerBlock, { kind: "prose" }>

const spanOf = (block: Span): Span =>
  block.side === "old"
    ? { path: block.path, start: block.start, end: block.end, side: "old" }
    : { path: block.path, start: block.start, end: block.end }

const codeBlockOf = (span: Span): CodeBlock => ({ kind: "code", ...spanOf(span) })

export const codeBlocks = (layer: Layer): ReadonlyArray<CodeBlock> =>
  layer.blocks.filter((block): block is CodeBlock => block.kind === "code")

export const noteOf = (layer: Layer): string =>
  layer.blocks
    .filter((block): block is ProseBlock => block.kind === "prose")
    .map((block) => block.markdown.trim())
    .filter((markdown) => markdown.length > 0)
    .join(" ")

export const spansOf = (layers: ReadonlyArray<Layer>): ReadonlyArray<Span> =>
  layers.flatMap((layer) => codeBlocks(layer).map(spanOf))

type Reach = { readonly start: number; readonly end: number }

type Reaches = { readonly new: ReadonlyArray<Reach>; readonly old: ReadonlyArray<Reach> }

type Claims = ReadonlyMap<string, Reaches>

const NOTHING: Reaches = { new: [], old: [] }

const reachesOf = (spans: ReadonlyArray<Span>): ReadonlyArray<Reach> => {
  const reaches: Array<{ start: number; end: number }> = []
  const ordered = spans.filter((span) => span.start <= span.end).toSorted((a, b) => a.start - b.start)
  for (const span of ordered) {
    const open = reaches.at(-1)
    if (open !== undefined && span.start <= open.end) open.end = Math.max(open.end, span.end)
    else reaches.push({ start: span.start, end: span.end })
  }
  return reaches
}

const bySide = (spans: ReadonlyArray<Span>): Reaches => ({
  new: reachesOf(spans.filter((span) => sideOf(span) === "new")),
  old: reachesOf(spans.filter((span) => sideOf(span) === "old")),
})

const claimsOf = (spans: ReadonlyArray<Span>): Claims => {
  const byPath = new Map<string, Array<Span>>()
  for (const span of spans) {
    const held = byPath.get(span.path)
    if (held === undefined) byPath.set(span.path, [span])
    else held.push(span)
  }
  return new Map([...byPath].map(([path, held]) => [path, bySide(held)]))
}

const reaching = (reaches: ReadonlyArray<Reach>, line: number): boolean => {
  let low = 0
  let high = reaches.length
  while (low < high) {
    const middle = (low + high) >>> 1
    const reach = reaches[middle]
    if (reach === undefined || reach.start > line) high = middle
    else low = middle + 1
  }
  const last = reaches[low - 1]
  return last !== undefined && last.end >= line
}

const held = (reaches: Reaches, placed: Placed): boolean =>
  heldAt(placed, (side, line) => reaching(reaches[side], line))

const holdsAny = (reaches: Reaches, changed: ReadonlyArray<Placed>): boolean =>
  changed.some((placed) => held(reaches, placed))

const changedHunks = (patch: Patch): ReadonlyArray<ReadonlyArray<Placed>> =>
  patch.hunks.map(placedHunk).filter((changed) => changed.length > 0)

const claimedRows = (claims: Claims, patch: Patch): ReadonlyArray<Placed> => {
  const reaches = claims.get(patch.path)
  if (reaches === undefined) return []
  return changedHunks(patch).flatMap((changed) => changed.filter((placed) => held(reaches, placed)))
}

export const linesClaimed = (patches: ReadonlyArray<Patch>, layer: Layer): LineCount => {
  const claims = claimsOf(spansOf([layer]))
  const rows = patches.flatMap((patch) => claimedRows(claims, patch))
  return {
    added: rows.filter((row) => row.kind === "added").length,
    removed: rows.filter((row) => row.kind === "removed").length,
  }
}

const runsOf = (path: string, side: Side, lines: ReadonlyArray<number>): ReadonlyArray<Span> => {
  const runs: Array<{ start: number; end: number }> = []
  for (const line of lines.toSorted((a, b) => a - b)) {
    const open = runs.at(-1)
    if (open !== undefined && line <= open.end + 1) open.end = Math.max(open.end, line)
    else runs.push({ start: line, end: line })
  }
  return runs.map((run) => spanOn(path, side, run))
}

const spanOn = (path: string, side: Side, run: Reach): Span =>
  side === "old" ? { path, start: run.start, end: run.end, side } : { path, start: run.start, end: run.end }

const missingRuns = (path: string, loose: ReadonlyArray<Placed>): ReadonlyArray<Span> => [
  ...runsOf(
    path,
    "new",
    loose.flatMap((placed) => (placed.kind === "added" && placed.new !== undefined ? [placed.new] : [])),
  ),
  ...runsOf(
    path,
    "old",
    loose.flatMap((placed) => (placed.kind === "removed" && placed.old !== undefined ? [placed.old] : [])),
  ),
]

type Tally = { readonly covered: number; readonly partial: number; readonly loose: ReadonlyArray<Placed> }

const tallyOf = (changed: ReadonlyArray<Placed>, reaches: Reaches): Tally => {
  const loose = changed.filter((placed) => !held(reaches, placed))
  const whole = changed.length > 0 && loose.length === 0
  const some = loose.length > 0 && loose.length < changed.length
  return { covered: whole ? 1 : 0, partial: some ? 1 : 0, loose }
}

export const coverage = (patches: ReadonlyArray<Patch>, layers: ReadonlyArray<Layer>): Coverage => {
  const claims = claimsOf(spansOf(layers))
  const files = patches.map((patch) => {
    const reaches = claims.get(patch.path) ?? NOTHING
    const tallies = changedHunks(patch).map((changed) => tallyOf(changed, reaches))
    return { tallies, missing: missingRuns(patch.path, tallies.flatMap((tally) => tally.loose)) }
  })
  const tallies = files.flatMap((file) => file.tallies)
  return {
    total: tallies.length,
    covered: tallies.reduce((sum, tally) => sum + tally.covered, 0),
    partial: tallies.reduce((sum, tally) => sum + tally.partial, 0),
    missing: files.flatMap((file) => file.missing),
  }
}

const sharedIn = (patch: Patch, claims: ReadonlyArray<Claims>): number => {
  const holding = claims.flatMap((claim) => {
    const reaches = claim.get(patch.path)
    return reaches === undefined ? [] : [reaches]
  })
  if (holding.length < 2) return 0
  return changedHunks(patch).filter((changed) => holding.filter((reaches) => holdsAny(reaches, changed)).length > 1)
    .length
}

export const sharedHunks = (
  patches: ReadonlyArray<Patch>,
  layers: ReadonlyArray<Layer>,
): number => {
  const claims = layers.map((layer) => claimsOf(spansOf([layer])))
  return patches.reduce((sum, patch) => sum + sharedIn(patch, claims), 0)
}

const runsSaid = (count: number): string =>
  count === 1
    ? "One run of changed lines the layers do not account for."
    : `${count} runs of changed lines the layers do not account for.`

const filesSaid = (count: number): string =>
  count === 1
    ? "One file the layers had no lines to order."
    : `${count} files the layers had no lines to order.`

const leftSaid = (runs: number, files: number): string => {
  if (runs > 0 && files > 0) return `${runsSaid(runs)} ${filesSaid(files)}`
  if (runs > 0) return runsSaid(runs)
  return files > 0 ? filesSaid(files) : ""
}

const unordered = (
  patches: ReadonlyArray<Patch>,
  layers: ReadonlyArray<Layer>,
  missing: ReadonlyArray<Span>,
): ReadonlyArray<Span> => {
  const named = new Set([
    ...spansOf(layers).map((span) => span.path),
    ...missing.map((span) => span.path),
  ])
  return patches
    .filter((patch) => !named.has(patch.path))
    .map((patch) => ({ path: patch.path, start: 1, end: 1 }))
}

export const remainderOf = (patches: ReadonlyArray<Patch>, layers: ReadonlyArray<Layer>): Layer | undefined => {
  const gap = coverage(patches, layers)
  const left = unordered(patches, layers, gap.missing)
  const spans = [...gap.missing, ...left]
  if (spans.length === 0) return undefined
  const said = leftSaid(gap.missing.length, left.length)
  return {
    title: REMAINDER_TITLE,
    blocks: [
      ...(said.length === 0 ? [] : [{ kind: "prose" as const, markdown: said }]),
      ...spans.map((span) => codeBlockOf(span)),
    ],
  }
}

export const withFullCoverage = (patches: ReadonlyArray<Patch>, layers: Layers): Layers => {
  const remainder = remainderOf(patches, layers.layers)
  return remainder === undefined ? layers : { ...layers, layers: [...layers.layers, remainder] }
}

export const proseAnchors = (layer: Layer): ReadonlyArray<ProseAnchor> => {
  const anchors: Array<ProseAnchor> = []
  let pending: Array<string> = []
  let last: CodeBlock | undefined
  for (const block of layer.blocks) {
    if (block.kind === "prose") {
      const markdown = block.markdown.trim()
      if (markdown.length > 0) pending.push(markdown)
      continue
    }
    for (const markdown of pending) {
      anchors.push({ path: block.path, line: block.start, markdown, after: false })
    }
    pending = []
    last = block
  }
  if (last === undefined) return anchors
  return [
    ...anchors,
    ...pending.map((markdown) => ({ path: last.path, line: last.end, markdown, after: true })),
  ]
}
