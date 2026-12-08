import { Effect, Option } from "effect"
import {
  codeBlocks,
  coverage,
  grouped,
  holdsRow,
  linesClaimed,
  noteOf,
  outdatedSpans,
  placedRows,
  placesOf,
  proseAnchors,
  quietKey,
  remainderOf,
  quietLayers,
  sharedHunks,
  sharedPaths,
  sideOf,
  sliceHolding,
  spansOf,
  splitsIn,
  stamped,
  statusOf,
  withFullCoverage,
  type Chain,
  type Coverage,
  type GroupedFiles,
  type LineCount,
  type OutdatedSpan,
  type Place,
  type Placed,
  type Span,
  type Split,
  type Layer,
  type Layers,
  type ProseAnchor,
  type Range,
  type Ticket,
  type Written,
} from "../domain/layers/index.ts"
import { treeOrder, type Patch } from "../domain/patch/index.ts"
import { AT_ONCE, Git, type Worktree } from "../service/git/index.ts"
import { Syntax } from "../service/syntax/index.ts"
import { Store, type StoredLayers } from "../service/store/index.ts"
import {
  isOpen,
  isPartVouched,
  isVouched,
  louderOf,
  partOf,
  sameBlob,
  sectionOf,
  vouch,
  vouchPart as vouchedPart,
  type ThreadStand,
} from "../domain/review/index.ts"
import { LayerIsTicket, NoLayers, NotVouched, UnknownFile, UnknownLayer } from "./error.ts"
import { reply, submit } from "./comments.ts"
import { readLayers, type LayersDocument } from "./document.ts"
import { behindIn, diffsOf, endOf, following, isStacked, movedIn, stacked, type Behind, type Moved, type StackEnd } from "./stack.ts"
import { holdsAny, ticketsOf, ticketsRead, topLevelOf, type ReportedTicket } from "./tickets.ts"
import { ASK_LEAD, list as threadsOn, type Thread } from "./threads.ts"
import { between, show as showPatch, type Between, type Showing, type ShownFile, type ShownHunk, type ShownPatch, type ShownRow } from "./patches.ts"
import { CONTEXT, patches as patchesIn, type Based, type BranchReading } from "./branches.ts"
import {
  fullBlob,
  keepMarked,
  blocksRead,
  readInRange,
  sinceInRange,
  readParts,
  restamped,
  stillRead,
  toggle,
  toggleInRange,
  type MarkedRange,
  type Marking,
  type PartlyRead,
  type RangeRead,
  type StackSince,
  type VouchReport,
} from "./vouching.ts"

const STALE_ADVICE =
  "These layers describe an older commit. Read the diff again and write a new revision with layers set."

const MOVED_ADVICE =
  "The refs of the moved layers point at other commits than when these layers were written. Read those pull requests again and write a new revision with layers set."

const OUTDATED_ADVICE =
  "The code under the outdated spans changed after these layers were written. Read those lines again and write a new revision with layers set."

export type ReportedPart = {
  readonly path: string
  readonly added: number
  readonly removed: number
  readonly read?: boolean
  readonly open?: number
  readonly stand?: ThreadStand
}

export type ReportedLayer = {
  readonly title: string
  readonly note: string
  readonly files: ReadonlyArray<string>
  readonly spans: ReadonlyArray<Span>
  readonly prose: ReadonlyArray<ProseAnchor>
  readonly covered: number
  readonly partial: number
  readonly added: number
  readonly removed: number
  readonly vanished: ReadonlyArray<string>
  readonly unclaimed: boolean
  readonly parts: ReadonlyArray<ReportedPart>
  readonly address: string
  readonly ticket?: number
  readonly sublayer?: number
  readonly key?: string
  readonly ref?: string
  readonly parent?: string
  readonly at?: string
  readonly from?: string
  readonly sliced?: boolean
  readonly groups?: ReadonlyArray<GroupedFiles>
  readonly read?: ReadonlyArray<string>
  readonly partly?: ReadonlyArray<PartlyRead>
  readonly since?: ReadonlyArray<StackSince>
  readonly done?: boolean
  readonly open?: number
  readonly stand?: ThreadStand
}

export type StackReading = {
  readonly read: ReadonlyArray<ReadonlyArray<string>>
  readonly partly: ReadonlyArray<ReadonlyArray<PartlyRead>>
  readonly since: ReadonlyArray<ReadonlyArray<StackSince>>
}

export type StackProgress = {
  readonly read: number
  readonly total: number
}

export type LayersReport = {
  readonly version: number
  readonly parent: number | undefined
  readonly head: string
  readonly branchHead: string
  readonly stale: boolean
  readonly advice?: string
  readonly written: string
  readonly summary: string
  readonly covered: number
  readonly partial: number
  readonly total: number
  readonly uncovered: ReadonlyArray<Span & { readonly address?: string }>
  readonly shared: number
  readonly split: ReadonlyArray<Split>
  readonly vanished: ReadonlyArray<string>
  readonly outdated: ReadonlyArray<OutdatedSpan>
  readonly layers: ReadonlyArray<ReportedLayer>
  readonly topLevel: number
  readonly tickets: ReadonlyArray<ReportedTicket>
  readonly moved?: ReadonlyArray<Moved>
  readonly stackEnd?: StackEnd
  readonly source?: LayerSource
  readonly behind?: ReadonlyArray<Behind>
}

export type LayerSource = "chain" | "document"

const unique = (paths: ReadonlyArray<string>): ReadonlyArray<string> => [...new Set(paths)]

const spansOfLayer = (layer: Layer): ReadonlyArray<Span> => spansOf([layer])

const fromStored = (stored: StoredLayers): Layers => ({
  ...stored,
  parent: Option.fromNullishOr(stored.parent),
})

const toStored = (layers: Layers): StoredLayers => ({
  ...layers,
  parent: Option.getOrUndefined(layers.parent),
})

const partIn = (patches: ReadonlyArray<Patch>, layer: Layer, path: string): ReportedPart =>
  Object.assign(
    { path },
    linesClaimed(
      patches.filter((patch) => patch.path === path),
      layer,
    ),
  )

const placedAt = (places: ReadonlyArray<Place>, at: number): Pick<ReportedLayer, "address" | "ticket" | "sublayer"> => {
  const place = places[at]
  if (place === undefined) return { address: String(at + 1) }
  if (place.sublayer === undefined) return { address: place.address }
  return { address: place.address, ticket: place.number, sublayer: place.sublayer }
}

const reportedLayers = (patches: ReadonlyArray<Patch>, layers: Layers): ReadonlyArray<ReportedLayer> => {
  const present = new Set(patches.map((patch) => patch.path))
  const full = withFullCoverage(patches, layers).layers
  const places = placesOf(full.length, layers.tickets ?? [])
  return full.map((layer, at) => {
    const named = unique(spansOfLayer(layer).map((span) => span.path))
    const gap = coverage(patches, [layer])
    const lines = linesClaimed(patches, layer)
    const files = named.filter((path) => present.has(path))
    return Object.assign(placedAt(places, at), {
      title: layer.title,
      note: noteOf(layer),
      files,
      spans: spansOfLayer(layer),
      prose: proseAnchors(layer).filter((anchor) => present.has(anchor.path)),
      covered: gap.covered,
      partial: gap.partial,
      added: lines.added,
      removed: lines.removed,
      vanished: named.filter((path) => !present.has(path)),
      unclaimed: at >= layers.layers.length,
      parts: files.map((path) => partIn(patches, layer, path)),
    })
  })
}

const adviceOf = (moved: boolean, outdated: ReadonlyArray<OutdatedSpan>): { readonly advice?: string } => {
  if (moved) return { advice: STALE_ADVICE }
  return outdated.length > 0 ? { advice: OUTDATED_ADVICE } : {}
}

const reportOf = (
  patches: ReadonlyArray<Patch>,
  layers: Layers,
  branchHead: string,
  outdated: ReadonlyArray<OutdatedSpan> = [],
): LayersReport => {
  const status = statusOf(patches, layers, branchHead)
  const reported = reportedLayers(patches, layers)
  return {
    version: status.version,
    parent: Option.getOrUndefined(status.parent),
    head: status.layersHead,
    branchHead: status.branchHead,
    stale: status.stale || outdated.length > 0,
    ...adviceOf(status.stale, outdated),
    written: layers.written,
    summary: layers.summary,
    covered: status.covered,
    partial: status.partial,
    total: status.total,
    uncovered: status.uncovered,
    shared: sharedHunks(patches, layers.layers),
    split: layers.split ?? [],
    vanished: status.vanished,
    outdated,
    layers: reported,
    topLevel: topLevelOf(layers),
    tickets: ticketsOf({ patches, layers, reported, outdated }),
  }
}

type StackRead = {
  readonly diffs: ReadonlyArray<ReadonlyArray<Patch>>
  readonly moved: ReadonlyArray<Moved>
  readonly end: Option.Option<StackEnd>
  readonly behind: ReadonlyArray<Behind>
}

const rangeFields = (range: Range | undefined): Pick<ReportedLayer, "key" | "ref" | "parent" | "at" | "from"> =>
  range === undefined ? {} : { key: range.ref, ref: range.ref, parent: range.parent, at: range.at, from: range.from }

const inGroups = (files: ReadonlyArray<string>, chain: Chain | undefined): Pick<ReportedLayer, "files" | "groups"> => {
  if (chain === undefined || chain.groups.length === 0) return { files }
  return grouped(files, chain.groups)
}

const filesInRange = (patches: ReadonlyArray<Patch>, named: ReadonlyArray<string>): ReadonlyArray<string> => {
  const order = treeOrder(patches.map((patch) => patch.path))
  return [...named.filter((path) => order.includes(path)), ...order.filter((path) => !named.includes(path))]
}

const rangeCoverage = (patches: ReadonlyArray<Patch>, layer: Layer): Coverage => {
  const gap = coverage(patches, [layer])
  return spansOfLayer(layer).length > 0 ? gap : { total: gap.total, covered: gap.total, partial: 0, missing: [] }
}

const changedIn = (patches: ReadonlyArray<Patch>): LineCount => ({
  added: patches.reduce((sum, patch) => sum + patch.added, 0),
  removed: patches.reduce((sum, patch) => sum + patch.removed, 0),
})

const partInRange = (patches: ReadonlyArray<Patch>, path: string): ReportedPart =>
  Object.assign({ path }, changedIn(patches.filter((patch) => patch.path === path)))

const rangedLayer = (
  patches: ReadonlyArray<Patch>,
  layer: Layer,
  placed: Pick<ReportedLayer, "address">,
  chain?: Chain,
): ReportedLayer => {
  const present = new Set(patches.map((patch) => patch.path))
  const named = unique(spansOfLayer(layer).map((span) => span.path))
  const { files, groups } = inGroups(filesInRange(patches, named), chain)
  const gap = rangeCoverage(patches, layer)
  return Object.assign(placed, rangeFields(layer.range), changedIn(patches), groups === undefined ? {} : { groups }, {
    title: layer.title,
    note: noteOf(layer),
    files,
    spans: spansOfLayer(layer),
    prose: proseAnchors(layer).filter((anchor) => present.has(anchor.path)),
    covered: gap.covered,
    partial: gap.partial,
    vanished: named.filter((path) => !present.has(path)),
    unclaimed: false,
    parts: files.map((path) => partInRange(patches, path)),
  })
}

const slicedLayer = (patches: ReadonlyArray<Patch>, layer: Layer, placed: Pick<ReportedLayer, "address">): ReportedLayer => {
  const present = new Set(patches.map((patch) => patch.path))
  const named = unique(spansOfLayer(layer).map((span) => span.path))
  const files = named.filter((path) => present.has(path))
  const gap = coverage(patches, [layer])
  return Object.assign(placed, rangeFields(layer.range), linesClaimed(patches, layer), {
    sliced: true,
    title: layer.title,
    note: noteOf(layer),
    files,
    spans: spansOfLayer(layer),
    prose: proseAnchors(layer).filter((anchor) => present.has(anchor.path)),
    covered: gap.covered,
    partial: gap.partial,
    vanished: named.filter((path) => !present.has(path)),
    unclaimed: layer.unclaimed === true,
    parts: files.map((path) => partIn(patches, layer, path)),
  })
}

const stackedLayer = (patches: ReadonlyArray<Patch>, layer: Layer, placed: Pick<ReportedLayer, "address">, chain?: Chain) =>
  layer.sliced === true ? slicedLayer(patches, layer, placed) : rangedLayer(patches, layer, placed, chain)

type Link = { readonly address: string; readonly positions: ReadonlyArray<number> }

const linkAddress = (layer: ReportedLayer): string => (layer.sliced === true ? String(layer.ticket ?? "") : layer.address)

const linksIn = (reported: ReadonlyArray<ReportedLayer>): ReadonlyArray<Link> =>
  unique(reported.map(linkAddress)).map((address) => ({
    address,
    positions: reported.flatMap((layer, at) => (linkAddress(layer) === address ? [at] : [])),
  }))

const linkGap = (read: StackRead, layers: ReadonlyArray<Layer>, link: Link): Coverage => {
  const first = link.positions[0] ?? 0
  const diff = read.diffs[first] ?? []
  const held = layers.filter((one, at) => link.positions.includes(at) && one.unclaimed !== true)
  const [only] = held
  if (only === undefined) return { total: 0, covered: 0, partial: 0, missing: [] }
  return only.sliced === true ? coverage(diff, held) : rangeCoverage(diff, only)
}

const total = (gaps: ReadonlyArray<Coverage>, key: "total" | "covered" | "partial"): number =>
  gaps.reduce((sum, gap) => sum + gap[key], 0)

const sourceOf = (layers: Layers): LayerSource => (layers.chain === undefined ? "document" : "chain")

const stackFields = (read: StackRead): Pick<LayersReport, "stale" | "advice" | "moved" | "stackEnd" | "behind"> => ({
  stale: read.moved.length > 0,
  behind: read.behind,
  ...(read.moved.length > 0 ? { advice: MOVED_ADVICE } : {}),
  moved: read.moved,
  ...Option.match(read.end, { onNone: () => ({}), onSome: (stackEnd) => ({ stackEnd }) }),
})

const stackedReportOf = (read: StackRead, layers: Layers, branchHead: string): LayersReport => {
  const places = placesOf(layers.layers.length, layers.tickets ?? [])
  const reported = layers.layers.map((layer, at) =>
    stackedLayer(read.diffs[at] ?? [], layer, placedAt(places, at), layers.chain),
  )
  const links = linksIn(reported)
  const gaps = links.map((link) => linkGap(read, layers.layers, link))
  return {
    version: layers.version,
    parent: Option.getOrUndefined(layers.parent),
    head: layers.head,
    branchHead,
    source: sourceOf(layers),
    ...stackFields(read),
    written: layers.written,
    summary: layers.summary,
    covered: total(gaps, "covered"),
    partial: total(gaps, "partial"),
    total: total(gaps, "total"),
    uncovered: gaps.flatMap((gap, at) => gap.missing.map((span) => ({ ...span, address: links[at]?.address ?? "" }))),
    shared: 0,
    split: [],
    vanished: unique(reported.flatMap((layer) => layer.vanished)),
    outdated: [],
    layers: reported,
    topLevel: topLevelOf(layers),
    tickets: ticketsOf({ patches: [], layers, reported, outdated: [], stacked: true, diffs: read.diffs }),
  }
}

const stackRead = Effect.fn("Review.Layers.stackRead")(function* (worktree: Worktree, layers: Layers) {
  const [diffs, moved, end, behind] = yield* Effect.all(
    [
      diffsOf(worktree, layers.layers, CONTEXT),
      movedIn(worktree, layers),
      endOf(worktree, layers.layers),
      behindIn(worktree, layers),
    ],
    { concurrency: 4 },
  )
  return { diffs, moved, end, behind } satisfies StackRead
})

const pathsOfLayer = (layer: Layer): ReadonlyArray<string> => codeBlocks(layer).map((block) => block.path)

const sourcesOf = Effect.fn("Review.Layers.sourcesOf")(function* (
  worktree: Worktree,
  paths: ReadonlyArray<string>,
) {
  const git = yield* Git
  const read = Effect.fn("Review.Layers.sourceOf")(function* (path: string) {
    const lines = yield* git.source(worktree, path)
    return [path, Option.getOrUndefined(lines) ?? []] as const
  })
  return new Map(yield* Effect.forEach(paths, read, { concurrency: AT_ONCE }))
})

const changedSinceWritten = (patches: ReadonlyArray<Patch>, layers: Layers): ReadonlyArray<string> =>
  Object.entries(layers.blobs ?? {})
    .filter(([path, blob]) => {
      const now = patches.find((patch) => patch.path === path)
      return now !== undefined && !sameBlob(now.blob, blob)
    })
    .map(([path]) => path)

const outdatedIn = Effect.fn("Review.Layers.outdatedIn")(function* (
  worktree: Worktree,
  patches: ReadonlyArray<Patch>,
  layers: Layers,
) {
  const changed = changedSinceWritten(patches, layers)
  if (changed.length === 0) return []
  return outdatedSpans(layers.layers, yield* sourcesOf(worktree, changed))
})

const splitsFound = Effect.fn("Review.Layers.splitsFound")(function* (
  patches: ReadonlyArray<Patch>,
  layers: ReadonlyArray<Layer>,
  sources: ReadonlyMap<string, ReadonlyArray<string>>,
) {
  const syntax = yield* Syntax
  const shared = new Set(sharedPaths(layers))
  const splitIn = (patch: Patch) =>
    Effect.map(syntax.functions(patch.path, sources.get(patch.path) ?? []), (found) => splitsIn(layers, patch, found))
  return (yield* Effect.forEach(patches.filter((patch) => shared.has(patch.path)), splitIn)).flat()
})

const storedLayers = Effect.fn("Review.Layers.storedLayers")(function* (worktree: Worktree) {
  const store = yield* Store
  const found = Option.map(yield* store.layers(worktree.path), fromStored)
  if (Option.isNone(found)) return found
  return Option.some(yield* following(worktree, found.value))
})

const reportWithDiffs = Effect.fn("Review.Layers.reportWithDiffs")(function* (
  worktree: Worktree,
  patches: ReadonlyArray<Patch>,
  layers: Layers,
) {
  if (!isStacked(layers.layers)) {
    return { report: reportOf(patches, layers, worktree.head, yield* outdatedIn(worktree, patches, layers)), diffs: undefined }
  }
  const read = yield* stackRead(worktree, layers)
  return { report: stackedReportOf(read, layers, worktree.head), diffs: read.diffs }
})

const reportNow = Effect.fn("Review.Layers.reportNow")(function* (
  worktree: Worktree,
  patches: ReadonlyArray<Patch>,
  layers: Layers,
) {
  return (yield* reportWithDiffs(worktree, patches, layers)).report
})

const sliced = Effect.fn("Review.Layers.sliced")(function* (
  worktree: Worktree,
  patches: ReadonlyArray<Patch>,
  input: LayersDocument,
) {
  const sources = yield* sourcesOf(worktree, unique(input.layers.flatMap(pathsOfLayer)))
  return {
    layers: stamped(input.layers, sources),
    blobs: Object.fromEntries(patches.filter((patch) => sources.has(patch.path)).map((patch) => [patch.path, patch.blob])),
    split: yield* splitsFound(patches, input.layers, sources),
  }
})

type Parted = { readonly layers: ReadonlyArray<Layer>; readonly tickets: ReadonlyArray<Ticket> }

const shifted = (ticket: Ticket, end: number): Ticket => (ticket.first >= end ? { ...ticket, first: ticket.first + 1 } : ticket)

const withRemainder = (parted: Parted, at: number, remainder: Layer): Parted => {
  const ticket = parted.tickets[at]
  if (ticket === undefined) return parted
  const end = ticket.first + ticket.count
  return {
    layers: [...parted.layers.slice(0, end), remainder, ...parted.layers.slice(end)],
    tickets: parted.tickets.map((one, index) => (index === at ? { ...one, count: one.count + 1 } : shifted(one, end))),
  }
}

const remainderIn = Effect.fn("Review.Layers.remainderIn")(function* (worktree: Worktree, parted: Parted, at: number) {
  const ticket = parted.tickets[at]
  const held = ticket === undefined ? [] : parted.layers.slice(ticket.first, ticket.first + ticket.count)
  const first = held[0]
  if (first?.sliced !== true || first.range === undefined) return Option.none<Layer>()
  const [diff = []] = yield* diffsOf(worktree, [first], CONTEXT)
  const left = remainderOf(diff, held)
  if (left === undefined) return Option.none<Layer>()
  return Option.some<Layer>({ ...left, range: first.range, sliced: true, unclaimed: true })
})

const withRemainders = Effect.fn("Review.Layers.withRemainders")(function* (worktree: Worktree, parted: Parted) {
  let now = parted
  for (const at of parted.tickets.keys()) {
    const found = yield* remainderIn(worktree, now, at)
    if (Option.isSome(found)) now = withRemainder(now, at, found.value)
  }
  return now
})

export const set = Effect.fn("Review.Layers.set")(function* (
  worktree: Worktree,
  text: string,
  written: string,
) {
  const store = yield* Store
  const input = yield* readLayers(text)
  const linked = { layers: yield* stacked(worktree, input), ...(input.chain === undefined ? {} : { chain: input.chain }) }
  const ranged = (yield* following(worktree, linked)).layers
  const parted = isStacked(ranged)
    ? yield* withRemainders(worktree, { layers: ranged, tickets: input.tickets })
    : { layers: ranged, tickets: input.tickets }
  const patches = yield* patchesIn(worktree)
  const previous = yield* storedLayers(worktree)
  const layers: Layers = {
    version: Option.match(previous, { onNone: () => 1, onSome: (old) => old.version + 1 }),
    parent: Option.map(previous, (old) => old.version),
    head: worktree.head,
    base: worktree.base,
    written,
    summary: input.summary,
    ...(isStacked(ranged) ? { layers: parted.layers } : yield* sliced(worktree, patches, input)),
    ...(parted.tickets.length === 0 ? {} : { tickets: parted.tickets }),
    ...(input.chain === undefined ? {} : { chain: input.chain }),
  }
  yield* store.saveLayers(worktree.path, toStored(layers))
  return yield* reportNow(worktree, patches, layers)
})

type Reading = {
  readonly patches: ReadonlyArray<Patch>
  readonly vouches: Readonly<Record<string, string>>
  readonly parts: ReadonlyArray<string>
  readonly ranged: ReadonlyArray<RangeRead>
}

const readInLayer = (layer: ReportedLayer, reading: Reading, at: number): ReadonlyArray<string> =>
  layer.at === undefined ? readInSlice(layer, reading) : (reading.ranged[at]?.read ?? [])

const partlyInLayer = (layer: ReportedLayer, reading: Reading, at: number): Pick<ReportedLayer, "partly" | "since"> =>
  layer.at === undefined ? {} : { partly: reading.ranged[at]?.partly ?? [], since: reading.ranged[at]?.since ?? [] }

const readInSlice = (layer: ReportedLayer, reading: Reading): ReadonlyArray<string> =>
  layer.files.filter((path) => {
    const blob = reading.patches.find((patch) => patch.path === path)?.blob ?? ""
    if (isVouched(reading.vouches, path, blob)) return true
    const spans = layer.spans.filter((span) => span.path === path)
    return reading.parts.includes(partOf(path, spans))
  })

const withRead = (report: LayersReport, reading: Reading): LayersReport => {
  const layers = report.layers.map((layer, at) => {
    const read = readInLayer(layer, reading, at)
    return Object.assign({}, layer, partlyInLayer(layer, reading, at), {
      read,
      done: layer.files.length > 0 && read.length === layer.files.length,
      parts: layer.parts.map((part) => ({ ...part, read: read.includes(part.path) })),
    })
  })
  return { ...report, layers, tickets: ticketsRead(report.tickets, layers) }
}

export type Placing = Pick<
  Thread,
  "file" | "side" | "start" | "end" | "about" | "layerAt" | "layerKey" | "layerFile" | "layerLines" | "writtenAddress"
>

const coversThread = (layer: ReportedLayer, thread: Placing): boolean =>
  layer.at === undefined &&
  layer.spans.some(
    (span) =>
      span.path === thread.file &&
      sideOf(span) === thread.side &&
      thread.start <= span.end &&
      thread.end >= span.start,
  )

const readsFile = (layer: ReportedLayer, file: string): boolean => layer.read?.includes(file) === true

const lastHolding = (layers: ReadonlyArray<ReportedLayer>, file: string, at: number): boolean =>
  layers.every((other, index) => index === at || !claims(other, file) || readsFile(other, file))

const positionsWhere = (layers: ReadonlyArray<ReportedLayer>, holds: (layer: ReportedLayer) => boolean): ReadonlyArray<number> =>
  layers.flatMap((layer, at) => (holds(layer) ? [at] : []))

const writtenLines = (thread: Placing): Written | undefined =>
  thread.layerLines === undefined ? undefined : { ...thread.layerLines, path: thread.layerFile ?? thread.file }

const writtenIn = (layers: ReadonlyArray<ReportedLayer>, thread: Placing): ReadonlyArray<number> => {
  const byKey = thread.layerKey === undefined ? [] : positionsWhere(layers, (layer) => layer.key === thread.layerKey)
  const found = byKey.length > 0 ? byKey : positionsWhere(layers, (layer) => layer.at === thread.layerAt)
  const claims = found.map((one) => ({ address: layers[one]?.address ?? "", spans: layers[one]?.spans ?? [] }))
  const at = found[sliceHolding(claims, writtenLines(thread), thread.writtenAddress)]
  return at === undefined ? [] : [at + 1]
}

export const layersHolding = (layers: ReadonlyArray<ReportedLayer>, thread: Placing): ReadonlyArray<number> => {
  if (thread.about === "branch") return []
  if (thread.layerAt !== undefined) return writtenIn(layers, thread)
  const covering = layers.flatMap((layer, at) => (coversThread(layer, thread) ? [at + 1] : []))
  if (covering.length > 0) return covering
  return layers.flatMap((layer, at) =>
    claims(layer, thread.file) && lastHolding(layers, thread.file, at) ? [at + 1] : [],
  )
}

const loudest = (threads: ReadonlyArray<Thread>): ThreadStand =>
  threads.reduce<ThreadStand>((stand, thread) => louderOf(stand, thread.stand), "gone")

const partWithThreads = (part: ReportedPart, threads: ReadonlyArray<Thread>): ReportedPart => {
  const here = threads.filter((thread) => (thread.layerFile ?? thread.file) === part.path)
  return Object.assign({}, part, { open: here.length, stand: loudest(here) })
}

const withThreads = (report: LayersReport, threads: ReadonlyArray<Thread>): LayersReport => {
  const open = threads
    .filter((thread) => isOpen(thread.stand) && (thread.layerAt !== undefined || !thread.movedPast))
    .map((thread) => ({ thread, layers: layersHolding(report.layers, thread) }))
  return {
    ...report,
    layers: report.layers.map((layer, at) => {
      const mine = open.filter((one) => one.layers.includes(at + 1)).map((one) => one.thread)
      return Object.assign({}, layer, {
        open: mine.length,
        stand: loudest(mine),
        parts: layer.parts.map((part) => partWithThreads(part, mine)),
      })
    }),
    tickets: report.tickets.map((ticket) => {
      const mine = open.filter((one) => holdsAny(ticket.layers, one.layers)).map((one) => one.thread)
      return Object.assign({}, ticket, { open: mine.length, stand: loudest(mine) })
    }),
  }
}

const markedRange = (layer: ReportedLayer): Option.Option<MarkedRange> =>
  layer.ref === undefined || layer.at === undefined
    ? Option.none()
    : Option.some({
        ref: layer.ref,
        parent: layer.parent ?? "",
        at: layer.at,
        from: layer.from ?? "",
        files: layer.files,
        ...(layer.sliced === true ? { spans: layer.spans } : {}),
      })

const rangesRead = Effect.fn("Review.Layers.rangesRead")(function* (
  worktree: Worktree,
  layers: ReadonlyArray<ReportedLayer>,
  marks: Readonly<Record<string, string>>,
  diffs: ReadonlyArray<ReadonlyArray<Patch>> | undefined,
) {
  const blocks = yield* blocksRead(worktree, layers)
  const readOne = (layer: ReportedLayer, at: number) =>
    Option.match(markedRange(layer), {
      onNone: () => Effect.succeed<RangeRead>({ read: [], partly: [], since: [] }),
      onSome: (range) => readInRange(worktree, range, { marks, blocks }, diffs?.[at]),
    })
  return yield* Effect.forEach(layers, readOne, { concurrency: AT_ONCE })
})

const readReport = Effect.fn("Review.Layers.readReport")(function* (reading: BranchReading) {
  const store = yield* Store
  const found = yield* storedLayers(reading.worktree)
  if (Option.isNone(found)) return Option.none<LayersReport>()
  const current = yield* store.state(reading.worktree.path)
  const files = reading.patches.map((patch) => ({ path: patch.path, blob: patch.blob }))
  const { report, diffs } = yield* reportWithDiffs(reading.worktree, reading.patches, found.value)
  const spans = report.layers.map((layer) => (layer.at === undefined ? layer.spans : []))
  return Option.some(
    withRead(report, {
      patches: reading.patches,
      vouches: current.vouches,
      parts: [...readParts(current.parts, files), ...(yield* stillRead(reading, current, spans))],
      ranged: yield* rangesRead(reading.worktree, report.layers, current.rangeMarks, diffs),
    }),
  )
})

export const view = Effect.fn("Review.Layers.view")(function* (reading: BranchReading) {
  const found = yield* readReport(reading)
  if (Option.isNone(found)) return Option.none<LayersReport>()
  return Option.some(withThreads(found.value, yield* threadsOn(reading)))
})

export const show = Effect.fn("Review.Layers.show")(function* (worktree: Worktree) {
  const found = yield* view({ worktree, patches: yield* patchesIn(worktree) })
  return yield* Option.match(found, {
    onNone: () => new NoLayers({ worktree: worktree.path }),
    onSome: Effect.succeed,
  })
})

const holdsSlices = (stored: StoredLayers): boolean => stored.layers.some((one) => one.sliced === true)

export const addressesOf = Effect.fn("Review.Layers.addressesOf")(function* (
  worktree: Worktree,
  placing: ReadonlyArray<Omit<Placing, "about">>,
) {
  const none = placing.map((): string | undefined => undefined)
  if (!placing.some((one) => one.layerAt !== undefined)) return none
  const stored = yield* (yield* Store).layers(worktree.path)
  if (!Option.exists(stored, holdsSlices)) return none
  const held = yield* read({ worktree, patches: yield* patchesIn(worktree) })
  return placing.map((one) => {
    const [at] = layersHolding(held.layers, Object.assign({ about: "line" as const }, one))
    return at === undefined ? undefined : held.layers[at - 1]?.address
  })
})

type WrittenLayer = { readonly layer?: string; readonly layerAddress?: string; readonly ticket?: string }

const writtenLayer = (report: LayersReport, thread: Placing, layers: ReadonlyArray<number>): WrittenLayer => {
  const layer = thread.layerAt === undefined ? undefined : report.layers[(layers[0] ?? 0) - 1]
  if (layer === undefined) return {}
  const ticket = layer.sublayer === undefined ? undefined : report.tickets.find((one) => one.number === layer.ticket)
  return { layer: layer.title, layerAddress: layer.address, ...(ticket === undefined ? {} : { ticket: ticket.title }) }
}

const sectionInLayer = (thread: Thread, layers: ReadonlyArray<number>): Partial<Pick<Thread, "section">> =>
  thread.layerAt === undefined || layers.length === 0 ? {} : { section: sectionOf(thread.stand, false) }

export const placeThreads = Effect.fn("Review.Layers.placeThreads")(function* (
  reading: BranchReading,
  threads: ReadonlyArray<Thread>,
) {
  const found = yield* readReport(reading)
  return threads.map((thread) => {
    const layers = Option.match(found, {
      onNone: (): ReadonlyArray<number> => [],
      onSome: (report) => layersHolding(report.layers, thread),
    })
    const named = Option.match(found, { onNone: () => ({}), onSome: (report) => writtenLayer(report, thread, layers) })
    return { ...thread, layers, ...named, ...sectionInLayer(thread, layers) }
  })
})

export const spansIn = Effect.fn("Review.Layers.spansIn")(function* (reading: BranchReading) {
  const found = yield* storedLayers(reading.worktree)
  return Option.match(found, {
    onNone: (): ReadonlyArray<ReadonlyArray<Span>> => [],
    onSome: (layers) =>
      isStacked(layers.layers) ? [] : reportedLayers(reading.patches, layers).map((layer) => layer.spans),
  })
})

const taggedRow = (
  spans: ReadonlyArray<ReadonlyArray<Span>>,
  path: string,
  row: ShownRow,
  placed: Placed | undefined,
): ShownRow => {
  if (placed === undefined) return row
  const layers = spans.flatMap((own, at) => (holdsRow(own, path, placed) ? [at + 1] : []))
  return layers.length === 0 ? row : { ...row, layers }
}

const taggedHunk = (spans: ReadonlyArray<ReadonlyArray<Span>>, path: string, hunk: ShownHunk): ShownHunk => {
  const placed = placedRows(hunk.rows)
  return Object.assign({}, hunk, {
    rows: hunk.rows.map((row, at) => taggedRow(spans, path, row, placed[at])),
  })
}

const taggedFile = (spans: ReadonlyArray<ReadonlyArray<Span>>, file: ShownFile): ShownFile =>
  Object.assign({}, file, { hunks: file.hunks.map((hunk) => taggedHunk(spans, file.path, hunk)) })

const onNewSide = (spans: ReadonlyArray<ReadonlyArray<Span>>): ReadonlyArray<ReadonlyArray<Span>> =>
  spans.map((own) => own.filter((span) => sideOf(span) === "new"))

export const tagSince = Effect.fn("Review.Layers.tagSince")(function* (worktree: Worktree, shown: ShownFile) {
  const spans = yield* spansIn({ worktree, patches: yield* patchesIn(worktree) })
  return spans.length === 0 ? shown : taggedFile(onNewSide(spans), shown)
})

const quietRow = (quiet: ReadonlyMap<string, ReadonlyArray<number>>, row: ShownRow): ShownRow => {
  const line = row.new ?? row.old
  const quietIn = line === undefined ? undefined : quiet.get(quietKey(row.kind, line))
  return quietIn === undefined ? row : { ...row, quietIn }
}

const quietFile = (
  spans: ReadonlyArray<ReadonlyArray<Span>>,
  patches: ReadonlyArray<Patch>,
  file: ShownFile,
): ShownFile => {
  const patch = patches.find((one) => one.path === file.path)
  if (patch === undefined) return file
  const quiet = quietLayers(patch, spans)
  if (quiet.size === 0) return file
  return Object.assign({}, file, {
    hunks: file.hunks.map((hunk) => Object.assign({}, hunk, { rows: hunk.rows.map((row) => quietRow(quiet, row)) })),
  })
}

export const tagRows = Effect.fn("Review.Layers.tagRows")(function* (worktree: Worktree, shown: ShownPatch) {
  const patches = yield* patchesIn(worktree)
  const spans = yield* spansIn({ worktree, patches })
  if (spans.length === 0) return shown
  return {
    ...shown,
    files: shown.files.map((file) => quietFile(spans, patches, taggedFile(spans, file))),
  } satisfies ShownPatch
})

export const read = Effect.fn("Review.Layers.read")(function* (reading: BranchReading) {
  const worktree = reading.worktree
  const found = yield* storedLayers(worktree)
  if (Option.isNone(found)) {
    return {
      layers: [] as ReadonlyArray<ReportedLayer>,
      tickets: [] as ReadonlyArray<ReportedTicket>,
      topLevel: 0,
      stale: false,
      summary: "",
      moved: [] as ReadonlyArray<Moved>,
    }
  }
  const report = yield* reportNow(worktree, reading.patches, found.value)
  return {
    layers: report.layers,
    tickets: report.tickets,
    topLevel: report.topLevel,
    stale: report.stale,
    rebased: found.value.base !== worktree.base,
    summary: found.value.summary,
    moved: report.moved ?? [],
    ...(report.stackEnd === undefined ? {} : { stackEnd: report.stackEnd }),
  }
})

const partsOfFile = (
  layers: ReadonlyArray<ReportedLayer>,
  file: string,
): ReadonlyArray<string> =>
  layers
    .map((layer) => layer.spans.filter((span) => span.path === file))
    .filter((spans) => spans.length > 0)
    .map((spans) => partOf(file, spans))

export const vouchPart = Effect.fn("Review.Layers.vouchPart")(function* (
  reading: BranchReading,
  file: string,
  part: string,
  marking: Marking = {},
) {
  const store = yield* Store
  const patch = reading.patches.find((one) => one.path === file)
  const onDisk = patch?.blob ?? ""
  const asked = marking.blob ?? onDisk
  const at = yield* keepMarked(reading.worktree, file, { blob: asked, onDisk, at: marking.at })
  const blob = yield* fullBlob(reading.worktree, asked)
  const held = yield* read(reading)
  const spans = held.layers.map((layer) => layer.spans)
  const current = yield* store.state(reading.worktree.path)
  const readBefore = yield* stillRead(reading, current, spans)
  const next =
    readBefore.includes(part) && !isPartVouched(current.parts, part, blob)
      ? unmarkedPart(current, file, part, readBefore)
      : yield* markedPart(reading, current, { file, part, blob, wanted: partsOfFile(held.layers, file), spans })
  yield* store.changeState(reading.worktree.path, (was) => ({
    ...was,
    parts: next.parts,
    vouches: next.vouches,
    vouchedAt: {
      ...restamped(was.vouchedAt, { ...was.vouches, ...was.parts }, { ...next.vouches, ...next.parts }, at),
      ...carriedStamps(next.carried, was.vouchedAt[file] ?? at),
    },
  }))
  const files = reading.patches.map((one) => ({ path: one.path, blob: one.blob }))
  const readAfter = yield* stillRead(reading, next, spans)
  return {
    vouched: files.filter((one) => isVouched(next.vouches, one.path, one.blob)).map((one) => one.path),
    parts: [...new Set([...readParts(next.parts, files), ...readAfter])],
    total: reading.patches.length,
  } satisfies VouchReport
})

const carriedStamps = (carried: ReadonlyArray<string>, at: string): Readonly<Record<string, string>> =>
  Object.fromEntries(carried.map((key) => [key, at]))

type Marks = {
  readonly vouches: Readonly<Record<string, string>>
  readonly parts: Readonly<Record<string, string>>
  readonly carried: ReadonlyArray<string>
}

const unmarkedPart = (current: Omit<Marks, "carried">, file: string, part: string, readBefore: ReadonlyArray<string>): Marks => {
  const { [part]: _unmarked, ...parts } = current.parts
  const lapsed = current.vouches[file]
  if (lapsed === undefined) return { vouches: current.vouches, parts, carried: [] }
  const { [file]: _whole, ...vouches } = current.vouches
  const carried = readBefore.filter((one) => one !== part && one.startsWith(`${file}@`) && !Object.hasOwn(parts, one))
  return { vouches, parts: { ...parts, ...Object.fromEntries(carried.map((one) => [one, lapsed])) }, carried }
}

type Pressed = {
  readonly file: string
  readonly part: string
  readonly blob: string
  readonly wanted: ReadonlyArray<string>
  readonly spans: ReadonlyArray<ReadonlyArray<Span>>
}

const markedPart = Effect.fn("Review.Layers.markedPart")(function* (
  reading: BranchReading,
  current: Omit<Marks, "carried">,
  pressed: Pressed,
) {
  const { file, blob } = pressed
  const parts = vouchedPart(current.parts, pressed.part, blob)
  const kept = yield* stillRead(reading, { vouches: current.vouches, parts }, pressed.spans)
  const whole =
    pressed.wanted.length > 0 && pressed.wanted.every((one) => isPartVouched(parts, one, blob) || kept.includes(one))
  const vouches =
    whole === isVouched(current.vouches, file, blob) ? current.vouches : vouch(current.vouches, file, blob)
  return { vouches, parts, carried: [] } satisfies Marks
})

export const askingFor = (told: { readonly count: number; readonly stale: boolean }): string => {
  if (told.count === 0) {
    return `${ASK_LEAD} Please write a reading order for it with \`adiff layers set\`, so the diff can be read in the order the change was made rather than by filename.`
  }
  if (told.stale) {
    return `${ASK_LEAD} The reading order on it describes an older commit — please read the diff again and write a new one with \`adiff layers set\`.`
  }
  return `${ASK_LEAD} Please revise its reading order with \`adiff layers set\`.`
}

type AskSeen = {
  readonly id?: string
  readonly body: string
  readonly settled?: boolean
  readonly removed?: boolean
}

export const openAskOf = (comments: ReadonlyArray<AskSeen>): string | undefined =>
  comments.find((one) => one.body.startsWith(ASK_LEAD) && one.settled !== true && one.removed !== true)?.id

export type Asking = {
  readonly file: string
  readonly body: string
  readonly id: string
  readonly at: string
  readonly open: string | undefined
}

export const askIn = Effect.fn("Review.Layers.askIn")(function* (worktree: Worktree, asking: Asking) {
  if (asking.open !== undefined) {
    return yield* reply(worktree, { to: asking.open, body: asking.body, id: asking.id, at: asking.at })
  }
  return yield* submit(worktree, {
    file: asking.file,
    side: "new",
    start: 1,
    end: 1,
    body: asking.body,
    id: asking.id,
    at: asking.at,
  })
})

const seenOf = (thread: Thread): AskSeen => ({
  id: thread.id,
  body: thread.body,
  settled: thread.settled,
  removed: thread.stand === "gone",
})

export const ask = Effect.fn("Review.Layers.ask")(function* (
  reading: BranchReading,
  request: { readonly id: string; readonly at: string },
) {
  const first = reading.patches[0]
  if (first === undefined) return yield* new UnknownFile({ file: "", known: [] })
  const told = yield* read(reading)
  const body = askingFor({ count: told.layers.length, stale: told.stale })
  const open = openAskOf((yield* threadsOn(reading)).map(seenOf))
  yield* askIn(reading.worktree, { file: first.path, body, id: request.id, at: request.at, open })
  return { asked: body }
})

const claims = (layer: ReportedLayer, file: string): boolean =>
  layer.at === undefined && layer.spans.some((span) => span.path === file)

export const vouchIn = Effect.fn("Review.Layers.vouchIn")(function* (
  reading: BranchReading,
  file: string,
  number: number,
  marking: Marking = {},
) {
  const held = yield* read(reading)
  const layer = held.layers[number - 1]
  if (layer === undefined) return yield* new UnknownLayer({ layer: number, known: held.layers.length })
  const holding = held.layers.filter((one) => claims(one, file)).length
  const spans = layer.spans.filter((span) => span.path === file)
  if (holding < 2 || spans.length === 0) return yield* toggle(reading, file, marking)
  return yield* vouchPart(reading, file, partOf(file, spans), marking)
})

const WHOLE = /^\d+$/

type Held = {
  readonly layers: ReadonlyArray<ReportedLayer>
  readonly tickets: ReadonlyArray<ReportedTicket>
}

const positionAt = Effect.fn("Review.Layers.positionAt")(function* (held: Held, address: string) {
  const position = held.layers.findIndex((layer) => layer.address === address)
  if (position !== -1) return position
  const ticket = held.tickets.find((one) => one.address === address)
  if (ticket === undefined) {
    return yield* new UnknownLayer({
      layer: WHOLE.test(address) ? Number(address) : address,
      known: held.layers.length,
      addresses: held.layers.map((layer) => layer.address),
    })
  }
  return yield* new LayerIsTicket({
    layer: address,
    title: ticket.title,
    sublayers: held.layers
      .filter((layer) => layer.ticket === ticket.number)
      .map((layer) => ({ address: layer.address, title: layer.title })),
  })
})

export const vouchAt = Effect.fn("Review.Layers.vouchAt")(function* (
  reading: BranchReading,
  file: string,
  address: string,
  marking: Marking = {},
) {
  const held = yield* read(reading)
  const position = yield* positionAt(held, address)
  const ranged = Option.flatMap(Option.fromNullishOr(held.layers[position]), markedRange)
  if (Option.isSome(ranged)) return yield* toggleInRange(reading, file, { range: ranged.value, stack: held.layers }, marking)
  return yield* vouchIn(reading, file, position + 1, marking)
})

export const readInRanges = Effect.fn("Review.Layers.readInRanges")(function* (
  reading: BranchReading,
  layers: ReadonlyArray<ReportedLayer>,
) {
  const store = yield* Store
  const current = yield* store.state(reading.worktree.path)
  const found = yield* rangesRead(reading.worktree, layers, current.rangeMarks, undefined)
  return {
    read: found.map((one) => one.read),
    partly: found.map((one) => one.partly),
    since: found.map((one) => one.since),
  } satisfies StackReading
})

export const stackProgress = Effect.fn("Review.Layers.stackProgress")(function* (reading: BranchReading) {
  const stored = yield* storedLayers(reading.worktree)
  if (Option.isNone(stored) || !isStacked(stored.value.layers)) return Option.none<StackProgress>()
  const found = yield* readReport(reading)
  if (Option.isNone(found)) return Option.none<StackProgress>()
  const ranged = found.value.layers.filter((layer) => layer.at !== undefined)
  if (ranged.length === 0) return Option.none<StackProgress>()
  return Option.some({
    read: ranged.reduce((sum, layer) => sum + (layer.read?.length ?? 0), 0),
    total: ranged.reduce((sum, layer) => sum + layer.files.length, 0),
  } satisfies StackProgress)
})

export const rangeAt = Effect.fn("Review.Layers.rangeAt")(function* (worktree: Worktree, address: string) {
  const held = yield* read({ worktree, patches: yield* patchesIn(worktree) })
  if (held.layers.length === 0) return yield* new NoLayers({ worktree: worktree.path })
  const layer = held.layers[yield* positionAt(held, address)]
  if (layer?.at === undefined || layer.from === undefined) return Option.none<Between>()
  return Option.some({
    parent: layer.parent ?? "",
    from: layer.from,
    at: layer.at,
    ...keyOf(layer.key),
    ...(layer.sliced === true ? { address: layer.address } : {}),
  } satisfies Between)
})

const keyOf = (key: string | undefined): Pick<Between, "key"> => (key === undefined ? {} : { key })

const narrowed = (shown: ShownPatch, layer: ReportedLayer | undefined): ShownPatch => ({
  ...shown,
  files: shown.files.filter((file) => layer?.files.includes(file.path) === true),
})

type Slice = { readonly files: ReadonlyArray<string>; readonly spans: ReadonlyArray<ReadonlyArray<Span>> }

type StoredShow = { readonly commits: Between; readonly slice?: Slice }

const ticketStart = (places: ReadonlyArray<Place>, layers: ReadonlyArray<Layer>, address: string): number => {
  const at = places.findIndex((place) => place.sublayer === 1 && String(place.number) === address)
  return layers[at]?.sliced === true ? at : -1
}

const sliceOf = (layers: ReadonlyArray<Layer>, layer: Layer): Slice => ({
  files: unique(spansOfLayer(layer).map((span) => span.path)),
  spans: layers.map((one) => (one.sliced === true && one.range?.ref === layer.range?.ref ? spansOfLayer(one) : [])),
})

type Addressed = { readonly layer: Layer | undefined; readonly own: boolean }

const addressed = (layers: Layers, address: string): Addressed => {
  const places = placesOf(layers.layers.length, layers.tickets ?? [])
  const own = places.findIndex((place) => place.address === address)
  return { layer: layers.layers[own === -1 ? ticketStart(places, layers.layers, address) : own], own: own !== -1 }
}

const showOf = (layers: ReadonlyArray<Layer>, layer: Layer, own: boolean): Option.Option<StoredShow> => {
  const range = layer.range
  if (range === undefined) return Option.none()
  const commits: Between = { parent: range.parent, from: range.from, at: range.at, key: range.ref }
  return Option.some(own && layer.sliced === true ? { commits, slice: sliceOf(layers, layer) } : { commits })
}

const storedRange = Effect.fn("Review.Layers.storedRange")(function* (worktree: Worktree, address: string) {
  const found = yield* storedLayers(worktree)
  if (Option.isNone(found) || !isStacked(found.value.layers)) return Option.none<StoredShow>()
  const { layer, own } = addressed(found.value, address)
  return layer === undefined ? Option.none<StoredShow>() : showOf(found.value.layers, layer, own)
})

const slicedPatch = (shown: ShownPatch, slice: Slice | undefined): ShownPatch =>
  slice === undefined
    ? shown
    : {
        ...shown,
        files: shown.files.filter((file) => slice.files.includes(file.path)).map((file) => taggedFile(slice.spans, file)),
      }

export const patchOf = Effect.fn("Review.Layers.patchOf")(function* (
  based: Based,
  address: string,
  showing: Showing,
) {
  const worktree = based.worktree
  const stored = yield* storedRange(worktree, address)
  if (Option.isSome(stored)) return slicedPatch(yield* between(based, stored.value.commits, showing), stored.value.slice)
  const held = yield* read({ worktree, patches: yield* patchesIn(worktree) })
  if (held.layers.length === 0) return yield* new NoLayers({ worktree: worktree.path })
  const layer = held.layers[yield* positionAt(held, address)]
  if (layer?.at === undefined || layer.from === undefined) {
    return narrowed(yield* tagRows(worktree, yield* showPatch(based, showing)), layer)
  }
  return yield* between(based, { parent: layer.parent ?? "", from: layer.from, at: layer.at }, showing)
})

export const sinceAt = Effect.fn("Review.Layers.sinceAt")(function* (
  based: Based,
  address: string,
  file: string,
  showing: Pick<Showing, "context">,
) {
  const worktree = based.worktree
  const found = yield* view({ worktree, patches: yield* patchesIn(worktree) })
  if (Option.isNone(found)) return yield* new NoLayers({ worktree: worktree.path })
  const layer = found.value.layers.find((one) => one.address === address)
  const range = Option.flatMap(Option.fromNullishOr(layer), markedRange)
  const since = layer?.since?.find((one) => one.path === file)
  if (Option.isNone(range) || since === undefined) return yield* new NotVouched({ file })
  return yield* sinceInRange(worktree, range.value, since, showing)
})
