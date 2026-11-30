import { useEffect, useRef, useState } from 'react'

import { loadLayerFile, loadReviewFile } from '@/lib/review-read.functions'
import type { RenderedReviewFile } from '@/lib/view-types'

/** A stacked layer: its address and the commits its own diff runs between. */
interface LayerAsk {
  layer: string
  from: string
  at: string
}

interface ReviewFilesInput {
  place: string
  branch: string
  files: RenderedReviewFile[]
  selected: string
  order: readonly string[]
  /** Read the files from this stacked layer's own diff rather than the branch's. */
  layer?: LayerAsk | null
}

/** What a read is of: the branch's diff, or a stacked layer's, so one never stands in for the other. */
const scopeOf = (layer: LayerAsk | null) => (layer === null ? '' : `${layer.from}..${layer.at}`)

/**
 * The newest rows read for a path, whatever version they are of. A file that changes on disk,
 * as when an agent answers a comment, keeps them on screen until its new rows are in, so the
 * diff is never torn down to "Reading…" and drawn again from scratch.
 */
const getLastRead = <Value>(loaded: ReadonlyMap<string, Value>, path: string) =>
  [...loaded].findLast(([key]) => key.startsWith(`${path}|`))?.[1]

const IDLE_MS = 200

const whenIdle = (work: () => void) => {
  if ('requestIdleCallback' in globalThis) {
    const id = requestIdleCallback(work)

    return () => {
      cancelIdleCallback(id)
    }
  }

  const id = setTimeout(work, IDLE_MS)

  return () => {
    clearTimeout(id)
  }
}

const readFile = (
  { place, branch, layer }: { place: string; branch: string; layer: LayerAsk | null },
  file: RenderedReviewFile,
) =>
  layer === null
    ? loadReviewFile({ data: { place, branch, path: file.path, fingerprint: file.fingerprint } })
    : loadLayerFile({ data: { place, branch, ...layer, path: file.path } })

/** A file's key in what was read: the diff it is of, its path, and its version. */
const keyOf = (scope: string, file: RenderedReviewFile) =>
  `${scope}|${file.path}|${file.fingerprint}`

export { getLastRead }
export type { LayerAsk }

export const useReviewFiles = ({
  place,
  branch,
  files,
  selected,
  order,
  layer = null,
}: ReviewFilesInput) => {
  const [loaded, setLoaded] = useState<ReadonlyMap<string, RenderedReviewFile>>(new Map())
  const asked = useRef(new Set<string>())
  const byPath = new Map(files.map((file) => [file.path, file]))
  const scope = scopeOf(layer)

  const want = async (file: RenderedReviewFile | undefined) => {
    if (file === undefined || file.rows.length > 0 || asked.current.has(keyOf(scope, file))) {
      return
    }

    const key = keyOf(scope, file)

    asked.current.add(key)

    const got = await readFile({ place, branch, layer }, file).catch(() => null)

    // A failed read leaves the rows as they were and is asked again on the next render.
    setLoaded((all) => (got === null ? all : new Map([...all, [key, got]])))

    if (got === null) {
      asked.current.delete(key)
    }
  }

  const current = byPath.get(selected)
  const at = order.indexOf(selected)

  const neighbours =
    at === -1 ? [] : [order[at + 1], order[at - 1]].map((path) => byPath.get(path ?? ''))

  useEffect(() => {
    void want(current)

    return whenIdle(() => {
      neighbours.forEach((file) => {
        void want(file)
      })
    })
  })

  return {
    /** The file's rows once in, under the outline's newest facts (its shas follow the head). */
    fileFor: (file: RenderedReviewFile) => {
      if (file.rows.length > 0) {
        return file
      }

      const got = loaded.get(keyOf(scope, file)) ?? getLastRead(loaded, `${scope}|${file.path}`)

      if (got === undefined) {
        return undefined
      }

      return { ...got, oldSha: file.oldSha, newSha: file.newSha }
    },
  }
}
