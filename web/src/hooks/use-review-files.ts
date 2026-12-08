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
const scopeOf = (layer: LayerAsk | null) =>
  layer === null ? '' : `${layer.layer}|${layer.from}..${layer.at}`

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

/** The first wait before a file whose new rows did not come is asked again, doubled each time. */
const RETRY_MS = 1000
const RETRY_MAX_MS = 30_000
const DOUBLED = 2
/** Failed reads after which the file's header says its new version does not read. */
const FAILING_AFTER = 3

const retryDelay = (tries: number) => Math.min(RETRY_MS * DOUBLED ** (tries - 1), RETRY_MAX_MS)

/**
 * Asks again for files whose new rows did not come, each after a wait that doubles, so a file
 * shown at an older version reads its new one without waiting for the page to draw again.
 */
const useRetries = (asked: { current: Set<string> }) => {
  const [, setTick] = useState(0)
  const counts = useRef(new Map<string, number>())
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  useEffect(() => {
    const all = timers.current

    return () => {
      all.forEach((timer) => {
        clearTimeout(timer)
      })

      all.clear()
    }
  }, [])

  return {
    isFailing: (key: string) => (counts.current.get(key) ?? 0) >= FAILING_AFTER,
    failed: (key: string) => {
      const count = (counts.current.get(key) ?? 0) + 1

      counts.current.set(key, count)

      const timer = setTimeout(() => {
        timers.current.delete(timer)
        asked.current.delete(key)
        setTick((tick) => tick + 1)
      }, retryDelay(count))

      timers.current.add(timer)
    },
    came: (key: string) => {
      counts.current.delete(key)
    },
  }
}

/** The files to read now: the selected one, and its neighbours once the browser is idle. */
const toWanted = ({
  files,
  selected,
  order,
}: Pick<ReviewFilesInput, 'files' | 'selected' | 'order'>) => {
  const byPath = new Map(files.map((file) => [file.path, file]))
  const at = order.indexOf(selected)

  return {
    current: byPath.get(selected),
    neighbours:
      at === -1 ? [] : [order[at + 1], order[at - 1]].map((path) => byPath.get(path ?? '')),
  }
}

/**
 * The file's rows once in, under the outline's newest facts (its shas follow the head). Rows of an
 * older version than the outline's say so in `olderRows` until the new ones come.
 */
const showRead = (
  file: RenderedReviewFile,
  { got, isFailing }: { got: RenderedReviewFile; isFailing: boolean },
): RenderedReviewFile => {
  const shown = { ...got, oldSha: file.oldSha, newSha: file.newSha }

  return got.fingerprint === file.fingerprint ? shown : { ...shown, olderRows: { isFailing } }
}

/** Asked already, or in at the outline's version. */
const isDone = (
  file: RenderedReviewFile,
  {
    asked,
    loaded,
    scope,
  }: { asked: ReadonlySet<string>; loaded: ReadonlyMap<string, RenderedReviewFile>; scope: string },
) =>
  file.rows.length > 0 ||
  asked.has(keyOf(scope, file)) ||
  loaded.get(keyOf(scope, file))?.fingerprint === file.fingerprint

const useReviewFiles = ({
  place,
  branch,
  files,
  selected,
  order,
  layer = null,
}: ReviewFilesInput) => {
  const [loaded, setLoaded] = useState<ReadonlyMap<string, RenderedReviewFile>>(new Map())
  const asked = useRef(new Set<string>())
  const retries = useRetries(asked)
  const scope = scopeOf(layer)

  const want = async (file: RenderedReviewFile | undefined) => {
    if (file === undefined || isDone(file, { asked: asked.current, loaded, scope })) {
      return
    }

    const key = keyOf(scope, file)

    asked.current.add(key)

    const got = await readFile({ place, branch, layer }, file).catch(() => null)

    setLoaded((all) => (got === null ? all : new Map([...all, [key, got]])))

    // Rows of another version than the outline's are shown until the right ones come.
    const settle = got?.fingerprint === file.fingerprint ? retries.came : retries.failed

    settle(key)
  }

  const { current, neighbours } = toWanted({ files, selected, order })

  useEffect(() => {
    void want(current)

    return whenIdle(() => {
      neighbours.forEach((file) => {
        void want(file)
      })
    })
  })

  return {
    fileFor: (file: RenderedReviewFile) => {
      if (file.rows.length > 0) {
        return file
      }

      const key = keyOf(scope, file)
      const got = loaded.get(key) ?? getLastRead(loaded, `${scope}|${file.path}`)

      return got === undefined
        ? undefined
        : showRead(file, { got, isFailing: retries.isFailing(key) })
    },
  }
}

export { getLastRead, useReviewFiles }
export type { LayerAsk }
