import { Effect, Option } from "effect"
import type { Layer, Range } from "../domain/layers/index.ts"
import { parsePatches } from "../domain/patch/index.ts"
import { Git, type Version, type Worktree } from "../service/git/index.ts"
import { placedInLayer, type Anchored } from "./placing.ts"
import { heldLayers } from "./stack.ts"

export type LayerLines = {
  readonly side: string
  readonly start: number
  readonly end: number
}

export type WrittenAnchor = Anchored & {
  readonly at?: string | undefined
  readonly layer?: string | undefined
  readonly address?: string | undefined
}

export type InLayer = {
  readonly layerAt: string
  readonly layerKey?: string
  readonly layerFile?: string
  readonly layerLines: LayerLines
  readonly layerOutdated?: boolean
  readonly writtenAddress?: string
}

type Written = { readonly id: string; readonly anchor: WrittenAnchor }

const linesOf = (anchor: WrittenAnchor): LayerLines => ({ side: anchor.side, start: anchor.start, end: anchor.end })

type WrittenUnder = { readonly at?: string | undefined; readonly layer?: string | undefined }

export const layerHolding = (layers: ReadonlyArray<Layer>, anchor: WrittenUnder): Layer | undefined => {
  const byKey = anchor.layer === undefined ? undefined : layers.find((layer) => layer.range?.ref === anchor.layer)
  return byKey ?? layers.find((layer) => layer.range !== undefined && layer.range.at === anchor.at)
}

const keyed = (anchor: WrittenAnchor, layer: Layer | undefined): { readonly layerKey?: string } => {
  const key = layer?.range?.ref ?? anchor.layer
  return key === undefined ? {} : { layerKey: key }
}

const versionOf =
  (path: string) =>
  (blob: Option.Option<string>): ReadonlyArray<Version> =>
    Option.isSome(blob) ? [{ path, blob: blob.value }] : []

const movedTo = Effect.fn("Review.Layered.movedTo")(function* (worktree: Worktree, anchor: WrittenAnchor, range: Range) {
  const git = yield* Git
  const commit = anchor.side === "new" ? range.at : range.from
  if (Option.isSome(yield* git.kept(worktree, `${commit}:${anchor.path}`))) return Option.none<string>()
  const written = yield* git.kept(worktree, anchor.version ?? "")
  if (Option.isNone(written)) return Option.none<string>()
  const changed = parsePatches(yield* git.between(worktree, range.from, range.at, 0))
  const there = (path: string) => Effect.map(git.kept(worktree, `${commit}:${path}`), versionOf(path))
  const shown = yield* Effect.forEach(
    changed.filter((patch) => patch.status !== "deleted").map((patch) => patch.path),
    there,
    { concurrency: 8 },
  )
  const [pair] = yield* git.paired(worktree, [{ path: anchor.path, blob: written.value }], shown.flat())
  return Option.fromNullishOr(pair?.to)
})

const placedAt = (worktree: Worktree, anchor: WrittenAnchor, range: Range) =>
  Effect.gen(function* () {
    const moved = yield* movedTo(worktree, anchor, range)
    const path = Option.getOrElse(moved, () => anchor.path)
    const placed = yield* placedInLayer(worktree, { ...anchor, path }, range)
    return { placed, moved }
  })

const placedOne = (worktree: Worktree, layers: ReadonlyArray<Layer>) => (written: Written) => {
  const { anchor } = written
  const layer = layerHolding(layers, anchor)
  const asWritten: InLayer = {
    layerAt: anchor.at ?? "",
    ...keyed(anchor, layer),
    layerLines: linesOf(anchor),
    ...(anchor.address === undefined ? {} : { writtenAddress: anchor.address }),
  }
  if (layer?.range === undefined) return Effect.succeed([written.id, asWritten] as const)
  return Effect.map(placedAt(worktree, anchor, layer.range), ({ placed, moved }) => {
    const filed = Option.match(moved, { onNone: () => asWritten, onSome: (layerFile) => ({ ...asWritten, layerFile }) })
    if (placed.outdated) return [written.id, { ...filed, layerOutdated: true }] as const
    const layerLines = { side: anchor.side, start: placed.start, end: placed.end }
    return [written.id, { ...filed, layerLines }] as const
  })
}

export const inLayers = Effect.fn("Review.Layered.inLayers")(function* (
  worktree: Worktree,
  written: ReadonlyArray<Written>,
) {
  const ranged = written.filter((one) => one.anchor.at !== undefined)
  if (ranged.length === 0) return new Map<string, InLayer>()
  const layers = yield* heldLayers(worktree)
  return new Map<string, InLayer>(yield* Effect.forEach(ranged, placedOne(worktree, layers), { concurrency: 8 }))
})
