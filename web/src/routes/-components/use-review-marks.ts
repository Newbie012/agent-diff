import { useState } from 'react'

import { markReviewFile } from '@/lib/review-read.functions'
import type { LayerFields, RenderedReview } from '@/lib/view-types'

interface ReviewMarksInput {
  place: string
  block: RenderedReview
  refresh: () => Promise<void>
  /** Takes the layers adiff answers a mark with (null without layers), so they show at once. */
  onLayers: (told: LayerFields | null) => void
}

const WHOLE = '*'

const flipKey = (layer: number | null, path: string) =>
  `${layer === null ? WHOLE : String(layer)}:${path}`

const describeFailure = (error: unknown) => (error instanceof Error ? error.message : String(error))

const countHolding = (block: RenderedReview, path: string) =>
  block.layers.filter((layer) => layer.files.includes(path)).length

type Marked = Awaited<ReturnType<typeof markReviewFile>>

/** The files adiff calls reviewed, with the reviewer's marks still on their way laid over them. */
const countReviewed = (block: RenderedReview, isReviewed: (path: string) => boolean) =>
  new Set([...block.reviewed, ...block.order].filter((path) => isReviewed(path))).size

/** The stack's read entries, a file per layer, with the reviewer's marks still on their way. */
const countStackRead = (
  block: RenderedReview,
  isReadIn: (layer: number, path: string) => boolean,
) =>
  block.layers.reduce(
    (sum, layer, at) =>
      layer.range === null ? sum : sum + layer.files.filter((path) => isReadIn(at, path)).length,
    0,
  )

const useReviewMarks = ({ place, block, refresh, onLayers }: ReviewMarksInput) => {
  const [flips, setFlips] = useState<ReadonlyMap<string, boolean>>(new Map())
  const [failure, setFailure] = useState<string | null>(null)

  const isReviewed = (path: string) =>
    flips.get(flipKey(null, path)) ?? block.reviewed.includes(path)

  /** A stacked layer reads its own diff, so a file in it is marked there and only there. */
  const isStacked = (layer: number | null): layer is number =>
    layer !== null && (block.layers[layer]?.range ?? null) !== null

  /**
   * A file marked reviewed whose content changed after the mark, unless it was marked again. In a
   * stacked layer, a file of that layer read before, as the layer's `since` names it.
   */
  const getSince = (path: string, layer: number | null = null) => {
    if (isStacked(layer)) {
      return isReadIn(layer, path)
        ? undefined
        : block.layers[layer]?.since.find((since) => since.path === path)
    }

    return isReviewed(path) ? undefined : block.since.find((since) => since.path === path)
  }

  const isReadIn = (layer: number, path: string) => {
    if (isStacked(layer)) {
      return flips.get(flipKey(layer, path)) ?? block.layers[layer]?.read.includes(path) === true
    }

    const whole = flips.get(flipKey(null, path))

    if (whole !== undefined) {
      return whole
    }

    return (
      flips.get(flipKey(layer, path)) ??
      (isReviewed(path) || block.layers[layer]?.read.includes(path) === true)
    )
  }

  /** Whether a layer's part of a file is read: adiff's `parts`, under a mark still on its way. */
  const isPartRead = (layer: number, path: string) =>
    flips.get(flipKey(layer, path)) ??
    flips.get(flipKey(null, path)) ??
    block.layers[layer]?.parts.find((part) => part.path === path)?.isRead === true

  const flip = async (key: string, wanted: boolean, call: () => Promise<Marked>) => {
    setFailure(null)
    setFlips((all) => new Map([...all, [key, wanted]]))

    try {
      const { told } = await call()

      onLayers(told)
      await refresh()

      return told
    } catch (error) {
      setFailure(`The file was not marked: ${describeFailure(error)}`)

      return null
    } finally {
      setFlips((all) => new Map([...all].filter(([one]) => one !== key)))
    }
  }

  /** Marks a file, or its part in a layer, and answers with the layers after the mark, if any. */
  const toggle = (path: string, layer: number | null) => {
    const isShared = layer !== null && (isStacked(layer) || countHolding(block, path) > 1)
    // The version on screen, so the mark is on what was read even if an agent writes meanwhile.
    const blob = block.files.find((file) => file.path === path)?.blob ?? ''
    const target = { place, branch: block.branch, path, blob }

    return isShared
      ? flip(flipKey(layer, path), !isReadIn(layer, path), () =>
          // The layer's address (`2.2`), which adiff takes, and not its place in the list.
          markReviewFile({
            data: { ...target, layer: block.layers[layer]?.address ?? String(layer + 1) },
          }),
        )
      : flip(flipKey(null, path), !isReviewed(path), () =>
          markReviewFile({ data: { ...target, layer: null } }),
        )
  }

  return {
    isReviewed,
    getSince,
    isReadIn,
    isPartRead,
    toggle,
    count: countReviewed(block, isReviewed),
    stackCount: countStackRead(block, isReadIn),
    failure,
    handleDismissFailure: () => {
      setFailure(null)
    },
  }
}

export { useReviewMarks }
