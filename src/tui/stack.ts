import type { Patch } from "../domain/patch/index.ts"
import type { Between, Moved, ReportedLayer, StackEnd } from "../review/index.ts"
import { onStack, rangedLayer, type StagedComment, type TuiState, writtenLayer, writtenUnder } from "./state.ts"

const SHORT = 7

export const shortCommit = (commit: string): string => commit.slice(0, SHORT)

export const rangeSaid = (layer: Pick<ReportedLayer, "from" | "at"> | undefined): string =>
  layer?.at === undefined || layer.from === undefined ? "" : `${shortCommit(layer.from)}..${shortCommit(layer.at)}`

export const writtenIn = (state: TuiState): { readonly range?: Between } => {
  const layer = rangedLayer(state)
  return rangeOf(layer)
}

const addressOf = (layer: ReportedLayer): { readonly address?: string } =>
  layer.sliced === true ? { address: layer.address } : {}

const rangeOf = (layer: ReportedLayer | undefined): { readonly range?: Between } => {
  if (layer?.at === undefined || layer.from === undefined) return {}
  const key = layer.key === undefined ? {} : { key: layer.key }
  return { range: { parent: layer.parent ?? "", from: layer.from, at: layer.at, ...key, ...addressOf(layer) } }
}

type Lines = { readonly start: number; readonly end: number }

export const heldIn = (
  state: TuiState,
  lines: Lines,
): Pick<StagedComment, "layerAt" | "layerKey" | "written" | "writtenAddress"> => {
  const layer = rangedLayer(state)
  if (layer?.at === undefined) return {}
  const address = layer.sliced === true ? { writtenAddress: layer.address } : {}
  return { layerAt: layer.at, ...(layer.key === undefined ? {} : { layerKey: layer.key }), written: lines, ...address }
}

const layerWrittenIn = (state: TuiState, entry: StagedComment): ReportedLayer | undefined => {
  const at = writtenLayer(state, entry)
  if (at !== undefined) return state.layers[at]
  return state.layers.find((one) => entry.layerAt !== undefined && one.at !== undefined && writtenUnder(one, entry))
}

export const rangeWritten = (state: TuiState, entry: StagedComment): { readonly range?: Between } =>
  rangeOf(layerWrittenIn(state, entry))

export const isRanged = (layer: Pick<ReportedLayer, "from" | "at"> | undefined): boolean => rangeSaid(layer).length > 0

export const inLayerOrder = (layer: ReportedLayer, patches: ReadonlyArray<Patch>): ReadonlyArray<Patch> => {
  const place = (patch: Patch): number => {
    const at = layer.files.indexOf(patch.path)
    return at === -1 ? layer.files.length : at
  }
  return patches.toSorted((one, two) => place(one) - place(two))
}

const stackStart = (state: TuiState, layerIndex: number): number =>
  state.stack.slice(0, layerIndex).reduce((sum, own) => sum + own.length, 0)

export const stackHolds = (state: TuiState, layerIndex: number): ReadonlyArray<number> => {
  const start = stackStart(state, layerIndex)
  return (state.stack[layerIndex] ?? []).map((_, at) => start + at)
}

export const stackOwner = (state: TuiState, fileIndex: number): number => {
  const owner = state.stack.findIndex((_, layerIndex) => stackHolds(state, layerIndex).includes(fileIndex))
  return owner === -1 ? state.layerIndex : owner
}

const stackIndexOf = (state: TuiState, layerIndex: number, path: string): number => {
  const at = (state.stack[layerIndex] ?? []).findIndex((patch) => patch.path === path)
  return at === -1 ? -1 : stackStart(state, layerIndex) + at
}

const layerWith = (state: TuiState, path: string): number => {
  if (stackIndexOf(state, state.layerIndex, path) !== -1) return state.layerIndex
  const found = state.stack.findIndex((own) => own.some((patch) => patch.path === path))
  return found === -1 ? state.layerIndex : found
}

export type Landing = { readonly patches: ReadonlyArray<Patch>; readonly patchIndex: number; readonly layerIndex: number }

export const stackLanding = (state: TuiState, path: string): Landing => {
  const layerIndex = layerWith(state, path)
  const at = stackIndexOf(state, layerIndex, path)
  return {
    patches: state.stack.flat(),
    layerIndex,
    patchIndex: at === -1 ? (stackHolds(state, layerIndex)[0] ?? 0) : at,
  }
}

export const writtenLanding = (state: TuiState, entry: StagedComment): Landing | undefined => {
  const layerIndex = writtenLayer(state, entry)
  if (layerIndex === undefined) return undefined
  const at = stackIndexOf(state, layerIndex, entry.file)
  return at === -1 ? undefined : { patches: state.stack.flat(), layerIndex, patchIndex: at }
}

export const branchLanding = (state: TuiState, path: string): Landing => {
  const at = state.branchPatches.findIndex((patch) => patch.path === path)
  return { patches: state.branchPatches, layerIndex: state.layerIndex, patchIndex: Math.max(0, at) }
}

export const shownList = (state: TuiState): ReadonlyArray<Patch> =>
  onStack(state) ? state.stack.flat() : state.branchPatches

const MOVED_ROOM = 13

const ASKING_ROOM = 24

const ASKING = " — press L to ask for a new one"

const movedSaid = (moved: ReadonlyArray<Moved>): string => {
  const addresses = moved.map((one) => one.address)
  const named = addresses.length === 1 ? `layer ${addresses[0] ?? ""}` : `layers ${addresses.slice(0, -1).join(", ")} and ${addresses.at(-1) ?? ""}`
  return `stale, ${named} moved`
}

export const movedBanner = (moved: ReadonlyArray<Moved>, room: number): string => {
  if (room < MOVED_ROOM) return "stale"
  return room >= ASKING_ROOM ? `${movedSaid(moved)}${ASKING}` : movedSaid(moved)
}

export const stackEndBanner = (end: StackEnd, room: number): string => {
  if (room < ASKING_ROOM) return `stack ends at ${shortCommit(end.at)}`
  return `stack ends at ${shortCommit(end.at)}, before the head at ${shortCommit(end.head)}`
}
