import { Effect, Option } from "effect"
import {
  anchorFor,
  enclosedBy,
  lineOn,
  parsePatches,
  rowsForRange,
  scopeLines,
  treeOrder,
  WHOLE_FILE,
  type FileStatus,
  type Hunk,
  type Patch,
  type Row,
  type Side,
} from "../domain/patch/index.ts"
import { Git, type Worktree } from "../service/git/index.ts"
import { UnknownFile, UnselectableRange } from "./error.ts"
import { CONTEXT, patches as patchesIn, type Based } from "./branches.ts"

const findPatch = (patches: ReadonlyArray<Patch>, file: string): Option.Option<Patch> =>
  Option.fromNullishOr(patches.find((patch) => patch.path === file))

export const blobOf = (patches: ReadonlyArray<Patch>, file: string): Option.Option<string> =>
  Option.map(findPatch(patches, file), (patch) => patch.blob)

export type Ranged = {
  readonly file: string
  readonly start: number
  readonly end: number
  readonly side: Side
}

export type Between = {
  readonly parent: string
  readonly from: string
  readonly at: string
  readonly key?: string
  readonly address?: string
}

export const layerOfRange = (range: Between): { readonly at: string; readonly layer?: string; readonly address?: string } => ({
  at: range.at,
  ...(range.key === undefined ? {} : { layer: range.key }),
  ...(range.address === undefined ? {} : { address: range.address }),
})

const wholeBetween = Effect.fn("Review.Diff.wholeBetween")(function* (worktree: Worktree, range: Between) {
  const git = yield* Git
  return parsePatches(yield* git.between(worktree, range.from, range.at, WHOLE_FILE))
})

const wholeFile = Effect.fn("Review.Diff.wholeFile")(function* (
  worktree: Worktree,
  file: string,
  range?: Between,
) {
  const only = range === undefined ? yield* patchesIn(worktree, WHOLE_FILE, file) : yield* wholeBetween(worktree, range)
  const found = only.length > 0 || range !== undefined ? only : yield* patchesIn(worktree, WHOLE_FILE)
  return yield* Option.match(findPatch(found, file), {
    onNone: () => new UnknownFile({ file, known: found.map((candidate) => candidate.path) }),
    onSome: Effect.succeed,
  })
})

export type Spot = { readonly side: Side; readonly line: number }

export type Picked = {
  readonly file: string
  readonly from: Spot
  readonly to: Spot
  readonly range?: Between | undefined
}

const rowAt = (patch: Patch, spot: Spot): number =>
  patch.rows.findIndex((row) =>
    Option.match(lineOn(row, spot.side), { onNone: () => false, onSome: (line) => line === spot.line }),
  )

export const picked = Effect.fn("Review.Diff.picked")(function* (worktree: Worktree, request: Picked) {
  const resolved = yield* wholeFile(worktree, request.file, request.range)
  const first = rowAt(resolved, request.from)
  const last = rowAt(resolved, request.to)
  const anchored = first === -1 || last === -1 ? Option.none() : anchorFor(resolved, first, last)
  return yield* Option.match(anchored, {
    onNone: () =>
      new UnselectableRange({ file: request.file, start: request.from.line, end: request.to.line }),
    onSome: (made) =>
      Effect.succeed({ file: request.file, side: made.side, start: made.start, end: made.end } satisfies Ranged),
  })
})

export const anchorWith = Effect.fn("Review.Diff.anchorWith")(function* (
  worktree: Worktree,
  request: Ranged,
  range?: Between,
) {
  const resolved = yield* wholeFile(worktree, request.file, range)

  const anchored = Option.flatMap(rowsForRange(resolved, request), ([first, last]) =>
    anchorFor(resolved, first, last, request.side),
  )

  return yield* Option.match(anchored, {
    onNone: () => new UnselectableRange({ file: request.file, start: request.start, end: request.end }),
    onSome: (made) => Effect.succeed({ anchor: made, patch: resolved }),
  })
})

export const anchor = (worktree: Worktree, request: Ranged) =>
  Effect.map(anchorWith(worktree, request), (found) => found.anchor)

export const list = patchesIn

export const source = Effect.fn("Review.Diff.source")(function* (worktree: Worktree, file: string) {
  const git = yield* Git
  const found = yield* git.source(worktree, file)
  return Option.getOrElse(found, (): ReadonlyArray<string> => [])
})

export const before = Effect.fn("Review.Diff.before")(function* (worktree: Worktree, file: string) {
  const git = yield* Git
  const found = yield* git.blob(worktree, file)
  return Option.getOrElse(found, (): ReadonlyArray<string> => [])
})

export type ShownRow = {
  readonly kind: "context" | "added" | "removed" | "note"
  readonly text: string
  readonly old?: number
  readonly new?: number
  readonly layers?: ReadonlyArray<number>
  readonly quietIn?: ReadonlyArray<number>
}

export type ShownHunk = {
  readonly header: string
  readonly scope: string
  readonly skipped: number
  readonly rows: ReadonlyArray<ShownRow>
}

export type ShownFile = {
  readonly path: string
  readonly previousPath: string
  readonly status: FileStatus
  readonly binary: boolean
  readonly generated: boolean
  readonly added: number
  readonly removed: number
  readonly blob: string
  readonly hunks: ReadonlyArray<ShownHunk>
  readonly enclosedBy: ReadonlyArray<number>
  readonly scopes: ReadonlyArray<ShownScope>
}

export type ShownScope = {
  readonly line: number
  readonly text: string
}

export type ShownPatch = {
  readonly branch: string
  readonly base: string
  readonly mergeBase: string
  readonly head: string
  readonly files: ReadonlyArray<ShownFile>
  readonly order: ReadonlyArray<string>
}

export type Showing = {
  readonly file: string | undefined
  readonly context: number | "all" | undefined
}

export const linesAround = (context: Showing["context"]): number => {
  if (context === "all") return WHOLE_FILE
  return context ?? CONTEXT
}

const GENERATED_NAME = /\.generated\./

const lineOf = (side: "old" | "new", line: Option.Option<number>): Partial<Record<"old" | "new", number>> =>
  Option.match(line, { onNone: () => ({}), onSome: (at) => ({ [side]: at }) })

const isNote = (hunk: Hunk, row: Row): boolean =>
  hunk.marker.length === 0 || (Option.isNone(row.oldLine) && Option.isNone(row.newLine))

const shownRow = (hunk: Hunk, row: Row): ShownRow =>
  isNote(hunk, row)
    ? { kind: "note", text: row.text }
    : { kind: row.kind, ...lineOf("old", row.oldLine), ...lineOf("new", row.newLine), text: row.text }

const shownHunk = (hunk: Hunk): ShownHunk => ({
  header: hunk.marker,
  scope: hunk.scope,
  skipped: hunk.skipped,
  rows: hunk.rows.map((row) => shownRow(hunk, row)),
})

const scopesOf = (lines: ReadonlyArray<string>): ReadonlyArray<ShownScope> =>
  scopeLines(lines).map((line) => ({ line, text: lines[line - 1] ?? "" }))

const shownFile = (
  patch: Patch,
  generated: ReadonlySet<string>,
  lines: ReadonlyArray<string>,
): ShownFile => ({
  path: patch.path,
  previousPath: patch.previousPath,
  status: patch.status,
  binary: patch.binary,
  generated: generated.has(patch.path) || GENERATED_NAME.test(patch.path),
  added: patch.added,
  removed: patch.removed,
  blob: patch.blob,
  hunks: patch.hunks.map(shownHunk),
  enclosedBy: enclosedBy(lines),
  scopes: scopesOf(lines),
})

const sourceShown = Effect.fn("Review.Diff.sourceShown")(function* (worktree: Worktree, patch: Patch) {
  if (patch.binary || patch.status === "deleted") return []
  return yield* source(worktree, patch.path)
})

const fileShown = (worktree: Worktree, generated: ReadonlySet<string>) => (patch: Patch) =>
  Effect.map(sourceShown(worktree, patch), (lines) => shownFile(patch, generated, lines))

export const shownAs = (
  patch: Patch,
  lines: ReadonlyArray<string>,
): ShownFile => shownFile(patch, new Set(), lines)

const onDisk = (patches: ReadonlyArray<Patch>): ReadonlyArray<string> =>
  patches.filter((patch) => patch.status !== "deleted").map((patch) => patch.path)

export const show = Effect.fn("Review.Diff.show")(function* (based: Based, showing: Showing) {
  const git = yield* Git
  const { worktree } = based
  const patches = yield* patchesIn(worktree, linesAround(showing.context), showing.file)
  const [generated] = yield* Effect.all(
    [git.generated(worktree, patches.map((patch) => patch.path)), git.keep(worktree, onDisk(patches))],
    { concurrency: 2 },
  )
  return {
    branch: worktree.branch,
    base: based.base,
    mergeBase: worktree.base,
    head: worktree.head,
    files: yield* Effect.forEach(patches, fileShown(worktree, generated), { concurrency: 16 }),
    order: treeOrder(patches.map((patch) => patch.path)),
  } satisfies ShownPatch
})

const sourceAt = Effect.fn("Review.Diff.sourceAt")(function* (worktree: Worktree, at: string, patch: Patch) {
  if (patch.binary || patch.status === "deleted") return []
  const git = yield* Git
  return Option.getOrElse(yield* git.fileAt(worktree, at, patch.path), (): ReadonlyArray<string> => [])
})

const fileAt = (worktree: Worktree, at: string, generated: ReadonlySet<string>) => (patch: Patch) =>
  Effect.map(sourceAt(worktree, at, patch), (lines) => shownFile(patch, generated, lines))

const asked = (file: string | undefined) => (patch: Patch): boolean => file === undefined || patch.path === file

export type Across = {
  readonly from: string
  readonly at: string
}

export const across = Effect.fn("Review.Diff.across")(function* (
  worktree: Worktree,
  range: Across,
  context: number,
  file?: string,
) {
  const git = yield* Git
  return parsePatches(yield* git.between(worktree, range.from, range.at, context)).filter(asked(file))
})

export const linesAt = Effect.fn("Review.Diff.linesAt")(function* (worktree: Worktree, commit: string, path: string) {
  const git = yield* Git
  return Option.getOrElse(yield* git.fileAt(worktree, commit, path), (): ReadonlyArray<string> => [])
})

export const between = Effect.fn("Review.Diff.between")(function* (
  based: Based,
  range: Between,
  showing: Showing,
) {
  const git = yield* Git
  const { worktree } = based
  const raw = yield* git.between(worktree, range.from, range.at, linesAround(showing.context))
  const patches = parsePatches(raw).filter(asked(showing.file))
  const generated = yield* git.generated(worktree, patches.map((patch) => patch.path))
  return {
    branch: worktree.branch,
    base: range.parent,
    mergeBase: range.from,
    head: range.at,
    files: yield* Effect.forEach(patches, fileAt(worktree, range.at, generated), { concurrency: 16 }),
    order: treeOrder(patches.map((patch) => patch.path)),
  } satisfies ShownPatch
})
