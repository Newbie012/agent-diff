import { Effect } from "effect"
import type { Layer } from "../domain/layers/index.ts"
import type { Worktree } from "../service/git/index.ts"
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
}

export type InLayer = {
  readonly layerAt: string
  readonly layerKey?: string
  readonly layerLines: LayerLines
  readonly layerOutdated?: boolean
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

const placedOne = (worktree: Worktree, layers: ReadonlyArray<Layer>) => (written: Written) => {
  const { anchor } = written
  const layer = layerHolding(layers, anchor)
  const asWritten: InLayer = { layerAt: anchor.at ?? "", ...keyed(anchor, layer), layerLines: linesOf(anchor) }
  if (layer?.range === undefined) return Effect.succeed([written.id, asWritten] as const)
  return Effect.map(placedInLayer(worktree, anchor, layer.range), (placed) => {
    if (placed.outdated) return [written.id, { ...asWritten, layerOutdated: true }] as const
    const layerLines = { side: anchor.side, start: placed.start, end: placed.end }
    return [written.id, { ...asWritten, layerLines }] as const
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
