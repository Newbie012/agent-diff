import { getPatch } from './adiff.server.ts'
import type { Address } from './adiff.server.ts'
import { keepRecent } from './keep-recent.ts'
import { keep, rendered, shasOf, toFileMeta, toReviewFile } from './review-rows.server.ts'

type Patch = Awaited<ReturnType<typeof getPatch>>

/** A stacked layer as the page asks for it: its address, and the commits its own diff runs between. */
interface LayerAsk {
  layer: string
  from: string
  at: string
}

/** The stacked layers' patches the server holds: a stack of pull requests, read one by one. */
const LAYER_PATCHES_KEPT = 24

/**
 * A layer's diff runs between two commits, so it never changes: kept by them and the address, not
 * by the head. The sublayers of a ranged ticket share the ticket's commits and each reads its own
 * files of that diff, so the address tells them apart. A read that fails is not kept.
 */
const layerPatches = keepRecent<Promise<Patch>>(LAYER_PATCHES_KEPT)

const isSameCommit = (one: string, other: string) =>
  one !== '' && other !== '' && (one.startsWith(other) || other.startsWith(one))

const readLayerPatch = async (address: Address, ask: LayerAsk) => {
  const patch = await getPatch(address, { context: 'all', layer: ask.layer })
  const shas = shasOf(patch)

  if (!isSameCommit(shas.head, ask.at) || !isSameCommit(shas.mergeBase, ask.from)) {
    throw new Error(`Layer ${ask.layer} names other commits now`)
  }

  return patch
}

/** The read, which forgets itself when it fails, so the next ask reads again. */
const readKept = async (address: Address, { ask, key }: { ask: LayerAsk; key: string }) => {
  try {
    return await readLayerPatch(address, ask)
  } catch (error) {
    layerPatches.forget(key)

    throw error
  }
}

const getLayerPatch = (address: Address, ask: LayerAsk) => {
  const key = `${address.repo}|${ask.layer}|${ask.from}..${ask.at}`
  const kept = layerPatches.get(key)

  if (kept !== undefined) {
    return kept
  }

  return layerPatches.set(key, readKept(address, { ask, key }))
}

/** Every file a stacked layer's own diff changes, without rows, as the outline carries the branch's. */
const getLayerFiles = async (address: Address, ask: LayerAsk) => {
  const patch = await getLayerPatch(address, ask)
  const shas = shasOf(patch)

  return patch.files.map((file) => toFileMeta(file, shas))
}

/** One file of a stacked layer's own diff, with its rows: the file as that pull request changed it. */
const getLayerFile = async (address: Address, ask: LayerAsk & { path: string }) => {
  const key = `${address.repo}|layer|${ask.layer}|${ask.from}..${ask.at}|${ask.path}`
  const kept = rendered.get(key)

  if (kept !== undefined) {
    return kept
  }

  const patch = await getLayerPatch(address, ask)
  const shas = shasOf(patch)
  const found = patch.files.find((candidate) => candidate.path === ask.path)

  if (found === undefined) {
    throw new Error(`${ask.path} is not in layer ${ask.layer}`)
  }

  return keep(key, toReviewFile(found, { shas, fingerprint: toFileMeta(found, shas).fingerprint }))
}

export { getLayerFile, getLayerFiles }
