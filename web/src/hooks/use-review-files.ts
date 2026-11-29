import { useCallback, useEffect, useRef, useState } from 'react'

import { loadReviewFile } from '@/lib/decks.functions'
import type { RenderedReviewFile } from '@/lib/view-types'

interface ReviewFilesInput {
  deck: string
  point: string
  branch: string
  files: RenderedReviewFile[]
  selected: string
  order: readonly string[]
}

const keyOf = (file: RenderedReviewFile) => `${file.path}|${file.fingerprint}`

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

export { getLastRead }

export const useReviewFiles = ({
  deck,
  point,
  branch,
  files,
  selected,
  order,
}: ReviewFilesInput) => {
  const [loaded, setLoaded] = useState<ReadonlyMap<string, RenderedReviewFile>>(new Map())
  const asked = useRef(new Set<string>())
  const byPath = new Map(files.map((file) => [file.path, file]))

  const want = useCallback(
    async (file: RenderedReviewFile | undefined) => {
      if (file === undefined || file.rows.length > 0 || asked.current.has(keyOf(file))) {
        return
      }

      asked.current.add(keyOf(file))

      const data = { deck, point, branch, path: file.path, fingerprint: file.fingerprint }
      const got = await loadReviewFile({ data }).catch(() => null)

      // A failed read leaves the rows as they were and is asked again on the next render.
      setLoaded((all) => (got === null ? all : new Map([...all, [keyOf(file), got]])))

      if (got === null) {
        asked.current.delete(keyOf(file))
      }
    },
    [deck, point, branch],
  )

  const current = byPath.get(selected)
  const at = order.indexOf(selected)
  const neighbours = [order[at + 1], order[at - 1]].map((path) => byPath.get(path ?? ''))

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

      const got = loaded.get(keyOf(file)) ?? getLastRead(loaded, file.path)

      if (got === undefined) {
        return undefined
      }

      return { ...got, oldSha: file.oldSha, newSha: file.newSha }
    },
  }
}
