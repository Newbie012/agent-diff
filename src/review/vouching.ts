import { Effect, Option } from "effect"
import { lineOn, parsePatches, type Patch, type Row, type Side } from "../domain/patch/index.ts"
import { holdsRow, placedPatch, sideOf, type Placed, type Span } from "../domain/layers/index.ts"
import { blocksOf, isBlockRead, linesOf, mechanicalIn, rowsRead, isVouched, type Block, type Read, type Mechanical, partOf, sameBlob, vouch, type Vouches } from "../domain/review/index.ts"
import { AT_ONCE, Git, NO_CONTENT, type Version, type Worktree } from "../service/git/index.ts"
import { Store, type BranchState } from "../service/store/index.ts"
import { NotVouched, UnknownFile, VouchedVersionGone } from "./error.ts"
import { CONTEXT, patches as patchesIn, type Based, type BranchReading } from "./branches.ts"
import { blobOf, linesAround, shownAs, type ShownFile, type Showing } from "./patches.ts"

export type VouchReport = {
  readonly vouched: ReadonlyArray<string>
  readonly parts: ReadonlyArray<string>
  readonly total: number
}

export type SinceReview = {
  readonly path: string
  readonly at: string
  readonly reviewed: string
  readonly added: number
  readonly removed: number
  readonly places: number
  readonly kept: boolean
  readonly layers: ReadonlyArray<number>
  readonly deleted?: true
}

export type ProgressReport = VouchReport & {
  readonly changed: ReadonlyArray<string>
  readonly since: ReadonlyArray<SinceReview>
}

export type Marking = {
  readonly blob?: string | undefined
  readonly at?: string | undefined
}

type Blobbed = { readonly path: string; readonly blob: string }

type Mark = { readonly key: string; readonly path: string; readonly blob: string; readonly at: string }

type Asked = { readonly mark: Mark; readonly deleted: boolean }

const pathOfMark = (mark: string): string => mark.split("@")[0] ?? ""

const changedSince = (
  marks: ReadonlyArray<Readonly<Record<string, string>>>,
  files: ReadonlyArray<Blobbed>,
): ReadonlyArray<string> => {
  const recorded = marks.flatMap((held) => Object.entries(held))
  const blobsOf = (file: Blobbed): ReadonlyArray<string> =>
    recorded.filter(([mark]) => pathOfMark(mark) === file.path).map(([, blob]) => blob)
  const lapsed = (file: Blobbed): boolean => {
    const blobs = blobsOf(file)
    return blobs.length > 0 && !blobs.some((blob) => sameBlob(blob, file.blob))
  }
  return files.filter(lapsed).map((file) => file.path)
}

export const readParts = (
  parts: Readonly<Record<string, string>>,
  files: ReadonlyArray<{ readonly path: string; readonly blob: string }>,
): ReadonlyArray<string> => {
  const blobs = new Map(files.map((file) => [file.path, file.blob]))
  return Object.entries(parts)
    .filter(([part, blob]) => sameBlob(blobs.get(pathOfMark(part)), blob))
    .map(([part]) => part)
}

export const restamped = (
  stamps: Readonly<Record<string, string>>,
  before: Vouches,
  after: Vouches,
  at: string,
): Readonly<Record<string, string>> => {
  const still = Object.entries(stamps).filter(([key]) => key in after && after[key] === before[key])
  const fresh = Object.keys(after)
    .filter((key) => before[key] !== after[key])
    .map((key) => [key, at] as const)
  return Object.fromEntries([...still, ...fresh])
}

export const now = Effect.sync(() => new Date().toISOString())

export const keepMarked = Effect.fn("Review.Vouch.keepMarked")(function* (
  worktree: Worktree,
  file: string,
  marked: { readonly blob: string; readonly onDisk: string; readonly at: string | undefined },
) {
  const git = yield* Git
  if (sameBlob(marked.blob, marked.onDisk)) yield* git.keep(worktree, [file])
  return marked.at ?? (yield* now)
})

export const fullBlob = Effect.fn("Review.Vouch.fullBlob")(function* (worktree: Worktree, blob: string) {
  const git = yield* Git
  return Option.getOrElse(yield* git.kept(worktree, blob), () => blob)
})

const blobIn = Effect.fn("Review.Vouch.blobIn")(function* (reading: BranchReading, file: string) {
  return yield* Option.match(blobOf(reading.patches, file), {
    onNone: () => new UnknownFile({ file, known: reading.patches.map((patch) => patch.path) }),
    onSome: Effect.succeed,
  })
})

const stateAfter = (was: BranchState, file: string, blob: string, at: string): BranchState => {
  const vouches = vouch(was.vouches, file, blob)
  const before = { ...was.vouches, ...was.parts }
  const after = { ...vouches, ...was.parts }
  return { ...was, vouches, vouchedAt: restamped(was.vouchedAt, before, after, at) }
}

export const toggle = Effect.fn("Review.Vouch.toggle")(function* (
  reading: BranchReading,
  file: string,
  marking: Marking = {},
) {
  const store = yield* Store
  const patches = reading.patches
  const onDisk = yield* blobIn(reading, file)
  const asked = marking.blob ?? onDisk
  const at = yield* keepMarked(reading.worktree, file, { blob: asked, onDisk, at: marking.at })
  const blob = yield* fullBlob(reading.worktree, asked)
  const current = yield* store.state(reading.worktree.path)
  const next = vouch(current.vouches, file, blob)
  yield* store.changeState(reading.worktree.path, (was) => stateAfter(was, file, blob, at))
  const files = patches.map((patch) => ({ path: patch.path, blob: patch.blob }))
  return {
    vouched: files.filter((one) => isVouched(next, one.path, one.blob)).map((one) => one.path),
    parts: readParts(current.parts, files),
    total: patches.length,
  } satisfies VouchReport
})

export type MarkedRange = {
  readonly ref: string
  readonly parent: string
  readonly at: string
  readonly from: string
  readonly files: ReadonlyArray<string>
  readonly spans?: ReadonlyArray<Span>
}

export type ReadLines = {
  readonly new: ReadonlyArray<number>
  readonly old: ReadonlyArray<number>
}

export type PartlyRead = {
  readonly path: string
  readonly read: number
  readonly total: number
  readonly lines: ReadLines
}

export type StackSince = {
  readonly path: string
  readonly reviewed: string
  readonly added: number
  readonly removed: number
  readonly places: number
  readonly kept: boolean
  readonly changes: Mechanical
}

export type RangeRead = {
  readonly read: ReadonlyArray<string>
  readonly partly: ReadonlyArray<PartlyRead>
  readonly since: ReadonlyArray<StackSince>
}

export type StackStart = { readonly ref?: string | undefined; readonly from?: string | undefined }

type Blocks = { readonly lines: Readonly<Record<string, string>>; readonly blocks: Readonly<Record<string, string>> }

const readOf = (read: Blocks): Read => ({
  line: (key) => Object.hasOwn(read.lines, key),
  block: (key) => Object.hasOwn(read.blocks, key),
})

const hasRead = (read: Blocks): boolean =>
  Object.keys(read.lines).length > 0 || Object.keys(read.blocks).length > 0

const rangeMark = (ref: string, path: string): string => `${ref}:${path}`

const markedPath = (key: string): { readonly ref: string; readonly path: string } => {
  const at = key.indexOf(":")
  return { ref: key.slice(0, at), path: key.slice(at + 1) }
}

const blobAt = Effect.fn("Review.Vouch.blobAt")(function* (worktree: Worktree, commit: string, path: string) {
  const git = yield* Git
  return Option.getOrElse(yield* git.kept(worktree, `${commit}:${path}`), () => "")
})

const commitNow = Effect.fn("Review.Vouch.commitNow")(function* (worktree: Worktree, range: MarkedRange) {
  const git = yield* Git
  return Option.getOrElse(yield* git.commitOf(worktree.path, range.ref), () => range.at)
})

const startNow = Effect.fn("Review.Vouch.startNow")(function* (worktree: Worktree, range: MarkedRange, commit: string) {
  const git = yield* Git
  const below = yield* git.commitOf(worktree.path, range.parent)
  if (Option.isNone(below)) return range.from
  const met = yield* git.sharedWith(yield* git.repoOf(worktree.path), below.value, commit)
  return met.length > 0 ? met : below.value
})

type Pairing = "paired" | "unpaired"

const diffNow = Effect.fn("Review.Vouch.diffNow")(function* (
  worktree: Worktree,
  range: MarkedRange,
  { commit, pairing }: { readonly commit: string; readonly pairing: Pairing },
) {
  const git = yield* Git
  const from = yield* startNow(worktree, range, commit)
  const read = pairing === "paired" ? git.between : git.betweenUnpaired
  return parsePatches(yield* read(worktree, from, commit, CONTEXT))
})

const isPaired = (patch: Patch): boolean => patch.status === "renamed" || patch.status === "copied"

const viewsOfFile = Effect.fn("Review.Vouch.viewsOfFile")(function* (
  worktree: Worktree,
  range: MarkedRange,
  { commit, paired }: { readonly commit: string; readonly paired: Patch },
) {
  if (!isPaired(paired)) return [blocksOf(paired)]
  const unpaired = (yield* diffNow(worktree, range, { commit, pairing: "unpaired" })).find(
    (one) => one.path === paired.path,
  )
  return [blocksOf(paired), ...(unpaired === undefined ? [] : [blocksOf(unpaired)])]
})

const NO_BLOB = /^0+$/

const isNoBlob = (blob: string): boolean => NO_BLOB.test(blob)

const emptyBlob = Effect.fn("Review.Vouch.emptyBlob")(function* (worktree: Worktree) {
  const git = yield* Git
  const [nothing] = yield* git.keep(worktree, [NO_CONTENT])
  return nothing ?? ""
})

const startOfMark = Effect.fn("Review.Vouch.startOfMark")(function* (
  worktree: Worktree,
  ref: string,
  stack: ReadonlyArray<StackStart>,
) {
  const git = yield* Git
  const layer = stack.find((one) => one.ref === ref && one.from !== undefined)
  if (layer?.from !== undefined) return Option.some(layer.from)
  return yield* git.commitOf(worktree.path, `${ref}^`)
})

const startOfRef = Effect.fn("Review.Vouch.startOfRef")(function* (
  worktree: Worktree,
  ref: string,
  stack: ReadonlyArray<StackStart>,
) {
  return [ref, yield* startOfMark(worktree, ref, stack)] as const
})

const versionDeleted = Effect.fn("Review.Vouch.versionDeleted")(function* (
  worktree: Worktree,
  marked: { readonly path: string; readonly ref: string },
) {
  const git = yield* Git
  const deletedIn = yield* git.lastChange(worktree, marked.ref, marked.path)
  if (Option.isNone(deletedIn)) return Option.none<string>()
  return yield* git.kept(worktree, `${deletedIn.value}^:${marked.path}`)
})

const blocksMarked = Effect.fn("Review.Vouch.blocksMarked")(function* (
  worktree: Worktree,
  marked: { readonly path: string; readonly ref: string; readonly blob: string; readonly start: Option.Option<string> },
  empty: string,
) {
  const git = yield* Git
  const before = Option.isNone(marked.start)
    ? Option.none<string>()
    : yield* git.kept(worktree, `${marked.start.value}:${marked.path}`)
  const deleted = isNoBlob(marked.blob)
  const read = deleted && Option.isNone(before) ? yield* versionDeleted(worktree, marked) : before
  const after = deleted ? empty : marked.blob
  const raw = yield* git.between(worktree, Option.getOrElse(read, () => empty), after, CONTEXT)
  return Option.match(Option.fromNullishOr(parsePatches(raw)[0]), {
    onNone: (): ReadonlyArray<string> => [],
    onSome: linesOf,
  })
})

const readAt =
  (blob: string) =>
  (blocks: ReadonlyArray<string>): ReadonlyArray<readonly [string, string]> =>
    blocks.map((block) => [block, blob] as const)

const blocksFromMarks = Effect.fn("Review.Vouch.blocksFromMarks")(function* (
  worktree: Worktree,
  marks: Readonly<Record<string, string>>,
  stack: ReadonlyArray<StackStart>,
) {
  const empty = yield* emptyBlob(worktree)
  const refs = [...new Set(Object.keys(marks).map((key) => markedPath(key).ref))]
  const startOf = (ref: string) => startOfRef(worktree, ref, stack)
  const starts = new Map(yield* Effect.forEach(refs, startOf, { concurrency: AT_ONCE }))
  const blocksOfOne = ([key, blob]: readonly [string, string]) => {
    const { ref, path } = markedPath(key)
    const found = blocksMarked(worktree, { path, ref, blob, start: starts.get(ref) ?? Option.none() }, empty)
    return Effect.map(found, readAt(blob))
  }
  return (yield* Effect.forEach(Object.entries(marks), blocksOfOne, { concurrency: AT_ONCE })).flat()
})

export const blocksRead = Effect.fn("Review.Vouch.blocksRead")(function* (
  worktree: Worktree,
  stack: ReadonlyArray<StackStart>,
) {
  const store = yield* Store
  const state = yield* store.state(worktree.path)
  const blocks = state.readBlocks ?? {}
  const lines = state.readLines ?? {}
  const done = state.linesFrom ?? {}
  const waiting = Object.fromEntries(Object.entries(state.rangeMarks).filter(([key, blob]) => done[key] !== blob))
  if (Object.keys(waiting).length === 0) return { lines, blocks } satisfies Blocks
  const turned = Object.fromEntries(yield* blocksFromMarks(worktree, waiting, stack))
  yield* store.changeState(worktree.path, (was) => ({
    ...was,
    readLines: { ...was.readLines, ...turned },
    linesFrom: { ...was.linesFrom, ...waiting },
  }))
  return { lines: { ...lines, ...turned }, blocks } satisfies Blocks
})

const isReadWhole = (views: ReadonlyArray<ReadonlyArray<Block>>, read: Blocks): boolean =>
  views.some((view) => view.length > 0 && view.every((block) => isBlockRead(block, readOf(read))))

type Remembering = {
  readonly key: string
  readonly blob: string
  readonly own: ReadonlyArray<Block>
}

const without = (stamps: Readonly<Record<string, string>> | undefined, gone: ReadonlySet<string>) =>
  Object.fromEntries(Object.entries(stamps ?? {}).filter(([key]) => !gone.has(key)))

const remembered = (was: BranchState, mark: Remembering): BranchState => ({
  ...was,
  rangeMarks: { ...was.rangeMarks, [mark.key]: mark.blob },
  linesFrom: { ...was.linesFrom, [mark.key]: mark.blob },
  readLines: {
    ...was.readLines,
    ...Object.fromEntries(mark.own.flatMap((block) => block.lines).map((line) => [line, mark.blob])),
  },
})

const forgotten = (was: BranchState, key: string, own: ReadonlyArray<Block>): BranchState => {
  const { [key]: _cleared, ...rangeMarks } = was.rangeMarks
  const lines = new Set(own.flatMap((block) => block.lines))
  const blocks = new Set(own.map((block) => block.key))
  return {
    ...was,
    rangeMarks,
    linesFrom: without(was.linesFrom, new Set([key])),
    readLines: without(was.readLines, lines),
    readBlocks: without(was.readBlocks, blocks),
  }
}

export type InStack = {
  readonly range: MarkedRange
  readonly stack: ReadonlyArray<StackStart>
}

const asMarked = Effect.fn("Review.Vouch.asMarked")(function* (
  worktree: Worktree,
  range: MarkedRange,
  { file, asked }: { readonly file: string; readonly asked: string | undefined },
) {
  const commit = yield* commitNow(worktree, range)
  const paired = (yield* diffNow(worktree, range, { commit, pairing: "paired" })).find((one) => one.path === file)
  const onDisk = paired?.blob ?? (yield* blobAt(worktree, commit, file))
  const blob = yield* fullBlob(worktree, asked ?? onDisk)
  if (paired === undefined || !sameBlob(blob, onDisk)) return { blob, views: [] }
  return { blob, views: yield* viewsOfFile(worktree, range, { commit, paired }) }
})

type HeldBlock = { readonly lines: ReadonlyArray<string>; readonly placed: ReadonlyArray<Placed> }

type Held = { readonly line: string; readonly placed: Placed }

const heldIn = (block: Block, places: ReadonlyMap<Row, Placed>, holds: (placed: Placed) => boolean): HeldBlock => {
  const kept = block.rows.flatMap((row, at): ReadonlyArray<Held> => {
    const placed = places.get(row as Row)
    const line = block.lines[at]
    return placed !== undefined && line !== undefined && holds(placed) ? [{ line, placed }] : []
  })
  return { lines: kept.map((one) => one.line), placed: kept.map((one) => one.placed) }
}

const blocksHeld = (patch: Patch, spans: ReadonlyArray<Span>): ReadonlyArray<HeldBlock> => {
  const places = placedPatch(patch)
  const holds = (placed: Placed): boolean => holdsRow(spans, patch.path, placed)
  return blocksOf(patch)
    .map((block) => heldIn(block, places, holds))
    .filter((one) => one.lines.length > 0)
}

const isHeldRead = (block: HeldBlock, read: Read): boolean => block.lines.every(read.line)

const linesHeld = (held: ReadonlyArray<HeldBlock>, blob: string): Readonly<Record<string, string>> =>
  Object.fromEntries(held.flatMap((block) => block.lines).map((line) => [line, blob]))

const sliceMarked = (was: BranchState, held: ReadonlyArray<HeldBlock>, blob: string): BranchState => ({
  ...was,
  readLines: { ...was.readLines, ...linesHeld(held, blob) },
})

const sliceUnmarked = (was: BranchState, held: ReadonlyArray<HeldBlock>): BranchState => ({
  ...was,
  readLines: without(was.readLines, new Set(held.flatMap((block) => block.lines))),
})

const slicePatch = Effect.fn("Review.Vouch.slicePatch")(function* (worktree: Worktree, range: MarkedRange, file: string) {
  const commit = yield* commitNow(worktree, range)
  return (yield* diffNow(worktree, range, { commit, pairing: "paired" })).find((one) => one.path === file)
})

const reportNow = Effect.fn("Review.Vouch.reportNow")(function* (reading: BranchReading) {
  const store = yield* Store
  const current = yield* store.state(reading.worktree.path)
  const files = reading.patches.map((one) => ({ path: one.path, blob: one.blob }))
  return {
    vouched: files.filter((one) => isVouched(current.vouches, one.path, one.blob)).map((one) => one.path),
    parts: readParts(current.parts, files),
    total: reading.patches.length,
  } satisfies VouchReport
})

const toggleBlob = Effect.fn("Review.Vouch.toggleBlob")(function* (reading: BranchReading, key: string, blob: string) {
  const store = yield* Store
  const before = yield* store.state(reading.worktree.path)
  const readNow = sameBlob(before.rangeMarks[key], blob)
  yield* store.changeState(reading.worktree.path, (was) => (readNow ? forgotten(was, key, []) : remembered(was, { key, blob, own: [] })))
  return yield* reportNow(reading)
})

const toggleInSlice = Effect.fn("Review.Vouch.toggleInSlice")(function* (
  reading: BranchReading,
  file: string,
  { range, stack }: InStack,
  spans: ReadonlyArray<Span>,
) {
  const store = yield* Store
  const { worktree } = reading
  const patch = yield* slicePatch(worktree, range, file)
  if (patch === undefined) return yield* new UnknownFile({ file, known: range.files })
  const held = blocksHeld(patch, spans)
  if (held.length === 0) return yield* toggleBlob(reading, rangeMark(range.ref, file), patch.blob)
  const read = readOf(yield* blocksRead(worktree, stack))
  const readNow = held.length > 0 && held.every((block) => isHeldRead(block, read))
  yield* store.changeState(worktree.path, (was) => (readNow ? sliceUnmarked(was, held) : sliceMarked(was, held, patch.blob)))
  return yield* reportNow(reading)
})

export const toggleInRange = Effect.fn("Review.Vouch.toggleInRange")(function* (
  reading: BranchReading,
  file: string,
  { range, stack }: InStack,
  marking: Marking = {},
) {
  const store = yield* Store
  const { worktree } = reading
  if (!range.files.includes(file)) return yield* new UnknownFile({ file, known: range.files })
  if (range.spans !== undefined) return yield* toggleInSlice(reading, file, { range, stack }, range.spans)
  const { blob, views } = yield* asMarked(worktree, range, { file, asked: marking.blob })
  const blocks = yield* blocksRead(worktree, stack)
  const own = views.flat()
  const key = rangeMark(range.ref, file)
  const before = yield* store.state(worktree.path)
  const readNow = sameBlob(before.rangeMarks[key], blob) || isReadWhole(views, blocks)
  yield* store.changeState(worktree.path, (was) =>
    readNow ? forgotten(was, key, own) : remembered(was, { key, blob, own }),
  )
  const current = yield* store.state(worktree.path)
  const files = reading.patches.map((one) => ({ path: one.path, blob: one.blob }))
  return {
    vouched: files.filter((one) => isVouched(current.vouches, one.path, one.blob)).map((one) => one.path),
    parts: readParts(current.parts, files),
    total: reading.patches.length,
  } satisfies VouchReport
})

const linesOn = (rows: ReadonlyArray<Row>, side: Side): ReadonlyArray<number> =>
  rows.flatMap((row) => Option.toArray(lineOn(row, side)))

const readLinesIn = (patch: Patch, blocks: Blocks): ReadLines => {
  const read = [...rowsRead(patch.hunks, readOf(blocks))]
  return {
    new: linesOn(read.filter((row) => row.kind === "added"), "new"),
    old: linesOn(read.filter((row) => row.kind === "removed"), "old"),
  }
}

const countedBlocks = (patches: ReadonlyArray<Patch>, paths: ReadonlyArray<string>, blocks: Blocks) =>
  paths.flatMap((path): ReadonlyArray<PartlyRead> => {
    const patch = patches.find((one) => one.path === path)
    if (patch === undefined) return []
    const own = blocksOf(patch)
    const read = own.filter((block) => isBlockRead(block, readOf(blocks))).length
    return [{ path, read, total: own.length, lines: readLinesIn(patch, blocks) }]
  })

const blobOfBlock = (block: Block, blocks: Blocks): string | undefined =>
  blocks.blocks[block.key] ?? block.lines.map((line) => blocks.lines[line]).find((blob) => blob !== undefined)

const blobsReadIn = (patch: Patch, blocks: Blocks): ReadonlyArray<string> => {
  const tally = new Map<string, number>()
  const read = readOf(blocks)
  for (const block of blocksOf(patch).filter((one) => isBlockRead(one, read))) {
    const blob = blobOfBlock(block, blocks)
    if (blob !== undefined && blob.length > 0) tally.set(blob, (tally.get(blob) ?? 0) + 1)
  }
  return [...tally.entries()].toSorted((one, two) => two[1] - one[1]).map(([blob]) => blob)
}

const INDEX_LINE = "index "

const blobBefore = (patch: Patch): string =>
  patch.headerLines.find((line) => line.startsWith(INDEX_LINE))?.slice(INDEX_LINE.length).split("..")[0] ?? ""

const WHOLE_BLOB = /^[0-9a-f]{40}$/

const named = (worktree: Worktree) => (blob: string) =>
  WHOLE_BLOB.test(blob)
    ? Effect.succeed<Version>({ path: blob, blob })
    : Effect.map(fullBlob(worktree, blob), (full): Version => ({ path: blob, blob: full }))

const readOfThisFile = Effect.fn("Review.Vouch.readOfThisFile")(function* (worktree: Worktree, patch: Patch, blocks: Blocks) {
  const git = yield* Git
  const read = blobsReadIn(patch, blocks)
  const versions = [patch.blob, blobBefore(patch)].filter((blob) => blob.length > 0 && !isNoBlob(blob))
  if (read.length === 0 || versions.length === 0) return undefined
  const gone = yield* Effect.forEach(read, named(worktree), { concurrency: AT_ONCE })
  const added = yield* Effect.forEach(versions, named(worktree), { concurrency: AT_ONCE })
  const paired = new Set((yield* git.paired(worktree, gone, added)).map((pair) => pair.from))
  return read.find((blob) => paired.has(blob))
})

const versionRead = Effect.fn("Review.Vouch.versionRead")(function* (
  worktree: Worktree,
  { path, patches, marks }: {
    readonly path: string
    readonly patches: ReadonlyArray<Patch>
    readonly marks: { readonly own: string | undefined; readonly blocks: Blocks }
  },
) {
  const patch = patches.find((one) => one.path === path)
  const found = marks.own ?? (patch === undefined ? undefined : yield* readOfThisFile(worktree, patch, marks.blocks))
  return found === undefined ? [] : [{ path, reviewed: found }]
})

const sinceDiff = Effect.fn("Review.Vouch.sinceDiff")(function* (
  worktree: Worktree,
  marked: { readonly reviewed: string; readonly now: string },
  context: number,
) {
  const git = yield* Git
  const kept = yield* git.kept(worktree, marked.reviewed)
  if (Option.isNone(kept)) return Option.none<Option.Option<Patch>>()
  const after = marked.now.length > 0 && !isNoBlob(marked.now) ? marked.now : yield* emptyBlob(worktree)
  const raw = yield* git.between(worktree, kept.value, after, context)
  return Option.some(Option.fromNullishOr(parsePatches(raw)[0]))
})

const NOTHING_CHANGED: Mechanical = { imports: 0, renamed: [], other: 0 }

const sinceOf = Effect.fn("Review.Vouch.sinceOf")(function* (
  worktree: Worktree,
  file: { readonly path: string; readonly reviewed: string; readonly now: string },
) {
  const told = { path: file.path, reviewed: file.reviewed }
  const found = yield* sinceDiff(worktree, { reviewed: file.reviewed, now: file.now }, 0)
  if (Option.isNone(found)) {
    return { ...told, added: 0, removed: 0, places: 0, kept: false, changes: NOTHING_CHANGED } satisfies StackSince
  }
  return {
    ...told,
    ...counted(found.value),
    kept: true,
    changes: Option.match(found.value, { onNone: () => NOTHING_CHANGED, onSome: mechanicalIn }),
  } satisfies StackSince
})

export const sinceInRange = Effect.fn("Review.Vouch.sinceInRange")(function* (
  worktree: Worktree,
  range: MarkedRange,
  file: { readonly path: string; readonly reviewed: string },
  showing: Pick<Showing, "context">,
) {
  const git = yield* Git
  const commit = yield* commitNow(worktree, range)
  const inLayer = yield* blobAt(worktree, commit, file.path)
  const found = yield* sinceDiff(worktree, { reviewed: file.reviewed, now: inLayer }, linesAround(showing.context))
  if (Option.isNone(found)) return yield* new VouchedVersionGone({ file: file.path, blob: file.reviewed })
  const lines = yield* git.fileAt(worktree, commit, file.path)
  const patch: Patch = {
    ...Option.getOrElse(found.value, () => unchanged(file.path)),
    path: file.path,
    previousPath: file.path,
    blob: inLayer,
    status: Option.isNone(lines) ? "deleted" : "changed",
  }
  return shownAs(patch, Option.getOrElse(lines, (): ReadonlyArray<string> => [])) satisfies ShownFile
})

const isWhole = (counted: PartlyRead): boolean => counted.total > 0 && counted.read === counted.total

const isPartly = (counted: PartlyRead): boolean => counted.read > 0 && counted.read < counted.total

const wholeUnpaired = Effect.fn("Review.Vouch.wholeUnpaired")(function* (
  worktree: Worktree,
  range: MarkedRange,
  read: { readonly commit: string; readonly patches: ReadonlyArray<Patch>; readonly blocks: Blocks },
) {
  const paired = read.patches.filter(isPaired).map((patch) => patch.path)
  if (paired.length === 0) return []
  const unpaired = yield* diffNow(worktree, range, { commit: read.commit, pairing: "unpaired" })
  return countedBlocks(unpaired, paired, read.blocks)
    .filter(isWhole)
    .map((one) => one.path)
})

const marksLeft = (range: MarkedRange, marks: Readonly<Record<string, string>>): ReadonlyArray<Version> =>
  Object.entries(marks).flatMap(([key, blob]): ReadonlyArray<Version> => {
    const { ref, path } = markedPath(key)
    return ref === range.ref && !range.files.includes(path) && !isNoBlob(blob) ? [{ path, blob }] : []
  })

const movedMarks = Effect.fn("Review.Vouch.movedMarks")(function* (
  worktree: Worktree,
  range: MarkedRange,
  { marks, unread }: { readonly marks: Readonly<Record<string, string>>; readonly unread: ReadonlyArray<Version> },
) {
  const git = yield* Git
  const left = marksLeft(range, marks)
  const shown = unread.filter((one) => one.blob.length > 0 && !isNoBlob(one.blob))
  if (left.length === 0 || shown.length === 0) return []
  const full = (one: Version) => Effect.map(fullBlob(worktree, one.blob), (blob) => ({ path: one.path, blob }))
  const gone = yield* Effect.forEach(left, full, { concurrency: AT_ONCE })
  const added = yield* Effect.forEach(shown, full, { concurrency: AT_ONCE })
  const marked = new Map(gone.map((one) => [one.path, one.blob]))
  return (yield* git.paired(worktree, gone, added)).flatMap((pair) => {
    const was = marked.get(pair.from)
    return was === undefined ? [] : [{ path: pair.to, reviewed: was }]
  })
})

const lineOfHeld = (placed: Placed): { readonly side: "new" | "old"; readonly line: number } | undefined => {
  if (placed.kind === "added") return placed.new === undefined ? undefined : { side: "new", line: placed.new }
  return placed.old === undefined ? undefined : { side: "old", line: placed.old }
}

const linesReadIn = (held: ReadonlyArray<HeldBlock>, read: Read): ReadLines => {
  const lines = held.filter((block) => isHeldRead(block, read)).flatMap((block) => block.placed.map(lineOfHeld))
  return {
    new: lines.flatMap((one) => (one?.side === "new" ? [one.line] : [])),
    old: lines.flatMap((one) => (one?.side === "old" ? [one.line] : [])),
  }
}

type SliceRead = { readonly spans: ReadonlyArray<Span>; readonly read: Read; readonly marks: Readonly<Record<string, string>> }

const NO_LINES: ReadLines = { new: [], old: [] }

const blobCounted = (range: MarkedRange, patch: Patch, marks: Readonly<Record<string, string>>): PartlyRead => ({
  path: patch.path,
  read: sameBlob(marks[rangeMark(range.ref, patch.path)], patch.blob) ? 1 : 0,
  total: 1,
  lines: NO_LINES,
})

const countedInSlice = (patches: ReadonlyArray<Patch>, range: MarkedRange, { spans, read, marks }: SliceRead) =>
  range.files.flatMap((path): ReadonlyArray<PartlyRead> => {
    const patch = patches.find((one) => one.path === path)
    if (patch === undefined) return []
    const held = blocksHeld(patch, spans)
    if (held.length === 0) return [blobCounted(range, patch, marks)]
    const done = held.filter((block) => isHeldRead(block, read)).length
    return [{ path, read: done, total: held.length, lines: linesReadIn(held, read) }]
  })

const readInSlice = Effect.fn("Review.Vouch.readInSlice")(function* (
  worktree: Worktree,
  range: MarkedRange,
  { spans, blocks, marks }: { readonly spans: ReadonlyArray<Span>; readonly blocks: Blocks; readonly marks: Readonly<Record<string, string>> },
  recorded: ReadonlyArray<Patch> | undefined,
) {
  const commit = yield* commitNow(worktree, range)
  const patches =
    commit === range.at && recorded !== undefined ? recorded : yield* diffNow(worktree, range, { commit, pairing: "paired" })
  const counted = countedInSlice(patches, range, { spans, read: readOf(blocks), marks })
  return {
    read: counted.filter(isWhole).map((one) => one.path),
    partly: counted.filter(isPartly),
    since: [],
  } satisfies RangeRead
})

export const readInRange = Effect.fn("Review.Vouch.readInRange")(function* (
  worktree: Worktree,
  range: MarkedRange,
  { marks, blocks }: { readonly marks: Readonly<Record<string, string>>; readonly blocks: Blocks },
  recorded: ReadonlyArray<Patch> | undefined,
) {
  if (range.spans !== undefined) return yield* readInSlice(worktree, range, { spans: range.spans, blocks, marks }, recorded)
  const marked = range.files.filter((path) => Object.hasOwn(marks, rangeMark(range.ref, path)))
  if (marked.length === 0 && !hasRead(blocks)) return { read: [], partly: [], since: [] } satisfies RangeRead
  const commit = yield* commitNow(worktree, range)
  const patches =
    commit === range.at && recorded !== undefined ? recorded : yield* diffNow(worktree, range, { commit, pairing: "paired" })
  const layerBlob = (path: string): string => patches.find((patch) => patch.path === path)?.blob ?? ""
  const byMark = new Set(marked.filter((path) => sameBlob(marks[rangeMark(range.ref, path)], layerBlob(path))))
  const rest = range.files.filter((path) => !byMark.has(path))
  const counted = countedBlocks(patches, rest, blocks)
  const whole = new Set([
    ...counted.filter(isWhole).map((one) => one.path),
    ...(yield* wholeUnpaired(worktree, range, { commit, patches: patches.filter((patch) => rest.includes(patch.path)), blocks })),
  ])
  const unread = rest.filter((path) => !whole.has(path))
  const versionOf = (path: string) =>
    versionRead(worktree, { path, patches, marks: { own: marks[rangeMark(range.ref, path)], blocks } })
  const found = (yield* Effect.forEach(unread, versionOf, { concurrency: AT_ONCE })).flat()
  const versioned = new Set(found.map((one) => one.path))
  const moved = yield* movedMarks(worktree, range, {
    marks,
    unread: unread.filter((path) => !versioned.has(path)).map((path) => ({ path, blob: layerBlob(path) })),
  })
  const reviewed = [...found, ...moved]
  const sinceOne = (one: { readonly path: string; readonly reviewed: string }) =>
    sinceOf(worktree, { ...one, now: layerBlob(one.path) })
  return {
    read: range.files.filter((path) => byMark.has(path) || whole.has(path)),
    partly: counted.filter((one) => isPartly(one) && !whole.has(one.path)),
    since: yield* Effect.forEach(reviewed, sinceOne, { concurrency: AT_ONCE }),
  } satisfies RangeRead
})

const marksOf = (state: BranchState): ReadonlyArray<Mark> =>
  [...Object.entries(state.vouches), ...Object.entries(state.parts)].map(([key, blob]) => ({
    key,
    path: pathOfMark(key),
    blob,
    at: state.vouchedAt[key] ?? "",
  }))

const newestFirst = (left: Mark, right: Mark): number => right.at.localeCompare(left.at)

const speaking = (marks: ReadonlyArray<Mark>, path: string, blob?: string): Option.Option<Mark> => {
  const own = marks.filter((mark) => mark.path === path && (blob === undefined || !sameBlob(mark.blob, blob)))
  const whole = own.find((mark) => mark.key === path)
  return Option.fromNullishOr(whole ?? own.toSorted(newestFirst)[0])
}

const contentNow = Effect.fn("Review.Vouch.contentNow")(function* (worktree: Worktree, file: string) {
  const git = yield* Git
  const [found] = yield* git.keep(worktree, [file])
  if (found !== undefined) return found
  const [nothing] = yield* git.keep(worktree, [NO_CONTENT])
  return nothing ?? ""
})

const diffSince = Effect.fn("Review.Vouch.diffSince")(function* (
  worktree: Worktree,
  file: string,
  kept: string,
  context: number,
) {
  const git = yield* Git
  const raw = yield* git.between(worktree, kept, yield* contentNow(worktree, file), context)
  return Option.fromNullishOr(parsePatches(raw)[0])
})

const placesIn = (patch: Patch): number => patch.hunks.filter((hunk) => hunk.marker.length > 0).length

const counted = (patch: Option.Option<Patch>) =>
  Option.match(patch, {
    onNone: () => ({ added: 0, removed: 0, places: 0 }),
    onSome: (found) => ({ added: found.added, removed: found.removed, places: placesIn(found) }),
  })

type LayerSpans = ReadonlyArray<ReadonlyArray<Span>>

const touchedRows = (patch: Patch): ReadonlyArray<Placed> => [...placedPatch(patch).values()]

const holdsAny = (own: ReadonlyArray<Span>, path: string, touched: ReadonlyArray<Placed>): boolean => {
  const onNew = own.filter((span) => sideOf(span) === "new")
  return touched.some((placed) => holdsRow(onNew, path, placed))
}

const layersTouched = (spans: LayerSpans, path: string, patch: Option.Option<Patch>): ReadonlyArray<number> => {
  const touched = Option.match(patch, { onNone: (): ReadonlyArray<Placed> => [], onSome: touchedRows })
  return spans.flatMap((own, at) => (holdsAny(own, path, touched) ? [at + 1] : []))
}

const untouchedParts = (spans: LayerSpans, path: string, touched: ReadonlyArray<number>): ReadonlyArray<string> =>
  spans.flatMap((own, at) => {
    const mine = own.filter((span) => span.path === path)
    return mine.length === 0 || touched.includes(at + 1) ? [] : [partOf(path, mine)]
  })

const partsStillRead = Effect.fn("Review.Vouch.partsStillRead")(function* (
  worktree: Worktree,
  patch: Patch,
  marked: string,
  spans: LayerSpans,
) {
  const git = yield* Git
  const kept = yield* git.kept(worktree, marked)
  if (Option.isNone(kept)) return []
  const since = yield* diffSince(worktree, patch.path, kept.value, CONTEXT)
  return untouchedParts(spans, patch.path, layersTouched(spans, patch.path, since))
})

type Lapsed = { readonly patch: Patch; readonly blob: string; readonly keys: ReadonlyArray<string> }

const lapsedMarks = (patches: ReadonlyArray<Patch>, marks: Vouches): ReadonlyArray<Lapsed> => {
  const grouped = new Map<string, Lapsed>()
  for (const [key, blob] of Object.entries(marks)) {
    const patch = patches.find((one) => one.path === pathOfMark(key))
    if (patch === undefined || sameBlob(blob, patch.blob)) continue
    const held = grouped.get(`${patch.path}|${blob}`)
    grouped.set(`${patch.path}|${blob}`, { patch, blob, keys: [...(held?.keys ?? []), key] })
  }
  return [...grouped.values()]
}

const keptOf = (lapsed: Lapsed, untouched: ReadonlyArray<string>): ReadonlyArray<string> =>
  lapsed.keys.includes(lapsed.patch.path) ? untouched : untouched.filter((part) => lapsed.keys.includes(part))

export const stillRead = Effect.fn("Review.Vouch.stillRead")(function* (
  reading: BranchReading,
  marks: Pick<BranchState, "vouches" | "parts">,
  spans: LayerSpans,
) {
  if (spans.length === 0) return []
  const lapsed = lapsedMarks(reading.patches, { ...marks.vouches, ...marks.parts })
  const keptIn = (one: Lapsed) =>
    Effect.map(partsStillRead(reading.worktree, one.patch, one.blob, spans), (untouched) => keptOf(one, untouched))
  const found = yield* Effect.forEach(lapsed, keptIn, { concurrency: 8 })
  return [...new Set(found.flat())]
})

const reportSince = Effect.fn("Review.Vouch.reportSince")(function* (
  worktree: Worktree,
  asked: Asked,
  spans: LayerSpans,
) {
  const git = yield* Git
  const { mark } = asked
  const told = {
    path: mark.path,
    at: mark.at,
    reviewed: mark.blob,
    ...(asked.deleted ? { deleted: true as const } : {}),
  }
  const kept = yield* git.kept(worktree, mark.blob)
  if (Option.isNone(kept)) return { ...told, added: 0, removed: 0, places: 0, kept: false, layers: [] }
  const patch = yield* diffSince(worktree, mark.path, kept.value, CONTEXT)
  return {
    ...told,
    ...counted(patch),
    kept: true,
    layers: layersTouched(spans, mark.path, patch),
  } satisfies SinceReview
})

const isGone = Effect.fn("Review.Vouch.isGone")(function* (worktree: Worktree, path: string) {
  const git = yield* Git
  return Option.isNone(yield* git.source(worktree, path))
})

const goneSince = Effect.fn("Review.Vouch.goneSince")(function* (
  worktree: Worktree,
  marks: ReadonlyArray<Mark>,
  patches: ReadonlyArray<Patch>,
) {
  const inDiff = new Set(patches.map((patch) => patch.path))
  const left = [...new Set(marks.map((mark) => mark.path))].filter((path) => !inDiff.has(path))
  const gone = yield* Effect.filter(left, (path) => isGone(worktree, path))
  return gone.flatMap((path) => Option.toArray(speaking(marks, path)))
})

const lapsedIn = (
  patches: ReadonlyArray<Patch>,
  marks: ReadonlyArray<Mark>,
  changed: ReadonlyArray<string>,
): ReadonlyArray<Asked> =>
  patches
    .filter((patch) => changed.includes(patch.path))
    .flatMap((patch) =>
      Option.toArray(speaking(marks, patch.path, patch.blob)).map((mark) => ({
        mark,
        deleted: patch.status === "deleted",
      })),
    )

const sinceReview = Effect.fn("Review.Vouch.sinceReview")(function* (
  reading: BranchReading,
  state: BranchState,
  changed: ReadonlyArray<string>,
  spans: LayerSpans,
) {
  const marks = marksOf(state)
  const gone = yield* goneSince(reading.worktree, marks, reading.patches)
  const asked = [
    ...lapsedIn(reading.patches, marks, changed),
    ...gone.map((mark) => ({ mark, deleted: true })),
  ]
  return yield* Effect.forEach(asked, (one) => reportSince(reading.worktree, one, spans), { concurrency: 8 })
})

export const progress = Effect.fn("Review.Vouch.progress")(function* (
  reading: BranchReading,
  spans: LayerSpans = [],
) {
  const store = yield* Store
  const current = yield* store.state(reading.worktree.path)
  const files = reading.patches.map((patch) => ({ path: patch.path, blob: patch.blob }))
  const changed = changedSince([current.vouches, current.parts], files)
  return {
    vouched: files.filter((file) => isVouched(current.vouches, file.path, file.blob)).map((f) => f.path),
    parts: [...readParts(current.parts, files), ...(yield* stillRead(reading, current, spans))],
    changed,
    since: yield* sinceReview(reading, current, changed, spans),
    total: reading.patches.length,
  } satisfies ProgressReport
})

const unchanged = (file: string): Patch => ({
  path: file,
  previousPath: file,
  blob: "",
  headerLines: [],
  status: "changed",
  binary: false,
  hunks: [],
  rows: [],
  added: 0,
  removed: 0,
})

const markOf = Effect.fn("Review.Vouch.markOf")(function* (worktree: Worktree, file: string) {
  const store = yield* Store
  const git = yield* Git
  const state = yield* store.state(worktree.path)
  const mark = yield* Option.match(speaking(marksOf(state), file), {
    onNone: () => new NotVouched({ file }),
    onSome: Effect.succeed,
  })
  const kept = yield* git.kept(worktree, mark.blob)
  if (Option.isNone(kept)) return yield* new VouchedVersionGone({ file, blob: mark.blob })
  return kept.value
})

export const since = Effect.fn("Review.Vouch.since")(function* (
  based: Based,
  file: string,
  showing: Pick<Showing, "context">,
) {
  const git = yield* Git
  const { worktree } = based
  const kept = yield* markOf(worktree, file)
  const inDiff = (yield* patchesIn(worktree, CONTEXT, file)).find((patch) => patch.path === file)
  const found = yield* diffSince(worktree, file, kept, linesAround(showing.context))
  const lines = yield* git.source(worktree, file)
  const patch: Patch = {
    ...Option.getOrElse(found, () => unchanged(file)),
    path: file,
    previousPath: file,
    blob: inDiff?.blob ?? "",
    status: Option.isNone(lines) ? "deleted" : "changed",
  }
  return shownAs(patch, Option.getOrElse(lines, (): ReadonlyArray<string> => [])) satisfies ShownFile
})
