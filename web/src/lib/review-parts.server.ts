import { toCommentFields, toLayerFields } from './adiff-answers.ts'
import { getProgress } from './adiff-progress.server.ts'
import {
  AdiffFailureError,
  getLayers,
  getThreads,
  layersRaw,
  listRaw,
  progressRaw,
} from './adiff.server.ts'
import type { Address } from './adiff.server.ts'
import { hash } from './review-rows.server.ts'
import { getBranchHead, openFirst, outlineKey, outlines, retagged } from './review.server.ts'
import type { ReviewOutline } from './view-types.ts'

/** What an event from adiff's watch says changed: a comment or answer, a mark, or the layers. */
type Part = 'comments' | 'state' | 'layers'

const PARTS: readonly Part[] = ['comments', 'state', 'layers']

const isPart = (kind: string): kind is Part => PARTS.some((part) => part === kind)

/**
 * The answers a change asks for again: a comment changes the marks on files and layers, a mark
 * (state) changes what is read, the layers and the marks. New layers change what is read too:
 * adiff names the layers a change since review touched, and keeps a layer read, by their spans.
 */
const getAsked = (parts: readonly Part[], hasLayers: boolean) => ({
  comments: parts.includes('comments') || parts.includes('state'),
  progress: parts.includes('state') || parts.includes('layers'),
  layers: parts.includes('layers') || (hasLayers && parts.length > 0),
})

/** The layers again, with the files when their rows now name other layers. */
const readLayers = async (address: Address) => {
  const told = await getLayers(address)
  const opened = await openFirst(address, { isWhole: false })
  const tagged = await retagged(address, { isWhole: false, opened, layers: told.layers })
  const files = tagged === opened ? {} : { files: tagged.files, order: tagged.patch.order }

  return { ...toLayerFields(told), ...files }
}

const NOTHING = Promise.resolve({})

/**
 * Only the answers a change touched, read again and laid over the outline the server keeps, so the
 * next whole read and a page that opens start from them. The page gets the same fields to merge.
 */
const getReviewParts = async (address: Address, parts: readonly Part[]) => {
  const kept = outlines.get(outlineKey(address))
  const asked = getAsked(parts, (kept?.layers.length ?? 0) > 0)

  const read = await Promise.all([
    asked.comments ? getThreads(address).then((listed) => toCommentFields(listed)) : NOTHING,
    asked.progress ? getProgress(address) : NOTHING,
    asked.layers ? readLayers(address) : NOTHING,
  ])

  const fields: Partial<ReviewOutline> = Object.assign({}, ...read)

  if (kept !== undefined) {
    outlines.set(outlineKey(address), { ...kept, ...fields })
  }

  return fields
}

/** A stamp of every answer the outline reads, for a page with no watch from `adiff serve`. */
const getReviewStamp = async (address: Address) => {
  try {
    const [comments, progress, layers] = await Promise.all([
      listRaw(address),
      progressRaw(address),
      layersRaw(address),
    ])

    return hash(`${getBranchHead(address)}\n${comments}\n${progress}\n${layers}`)
  } catch (error) {
    return error instanceof AdiffFailureError ? error.type : 'failed'
  }
}

export { getReviewParts, getReviewStamp, isPart, PARTS }
export type { Part }
