import { useEffect, useRef, useState } from 'react'

import { loadLayerFiles } from '@/lib/review-read.functions'
import type { RenderedReviewFile, ReviewLayer } from '@/lib/view-types'

import type { LayerAsk } from './use-review-files'

/** What the page asks for a stacked layer: its address and its range's commits; null for others. */
const getLayerAsk = (layer: ReviewLayer | undefined): LayerAsk | null =>
  layer?.range === null || layer === undefined
    ? null
    : { layer: layer.address, from: layer.range.from, at: layer.range.at }

/**
 * A stacked layer's own files, without rows, read once per layer and range when the rail opens it.
 * A range names fixed commits, so a new order that moves a layer's ref reads it again.
 */
const useLayerFiles = ({
  place,
  branch,
  ask,
}: {
  place: string
  branch: string
  ask: LayerAsk | null
}) => {
  const [read, setRead] = useState<ReadonlyMap<string, RenderedReviewFile[]>>(new Map())
  const asked = useRef(new Set<string>())
  const key = ask === null ? null : `${ask.layer}|${ask.from}..${ask.at}`

  useEffect(() => {
    if (ask === null || key === null || asked.current.has(key)) {
      return
    }

    asked.current.add(key)

    const load = async () => {
      const got = await loadLayerFiles({ data: { place, branch, ...ask } }).catch(() => null)

      // A failed read is asked again on the next render.
      if (got === null) {
        asked.current.delete(key)
      } else {
        setRead((all) => new Map([...all, [key, got]]))
      }
    }

    void load()
  })

  return key === null ? undefined : read.get(key)
}

export { getLayerAsk, useLayerFiles }
