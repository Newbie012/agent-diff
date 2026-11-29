import { useEffect, useRef, useState } from 'react'

import { getLastRead, useReviewFiles } from '@/hooks/use-review-files'
import { loadSinceFile } from '@/lib/decks.functions'
import { isChangedIn } from '@/lib/since-review'
import type { RenderedReviewFile, ReviewOutline, SinceReview } from '@/lib/view-types'

interface SinceInput {
  deck: string
  point: string
  branch: string
  since: SinceReview[]
  selected: string
  /** The open layer in the layers rail, from 0, else null. */
  layer: number | null
  /** The selected file as the branch shows it, once its rows are in. */
  current: RenderedReviewFile | undefined
}

type SinceMode = 'since' | 'full'

const keyOf = (since: SinceReview, blob: string) => `${since.path}|${since.reviewed}|${blob}`

type SinceAsk = Parameters<typeof loadSinceFile>[0]['data']

/**
 * The rows since review, null when adiff no longer has the reviewed version, or undefined when
 * the request failed, so it is asked again rather than taken as gone.
 */
const readSince = async (data: SinceAsk) => {
  try {
    return await loadSinceFile({ data })
  } catch {
    return undefined
  }
}

/**
 * A file can open on what changed since review when adiff kept the version that was reviewed, and
 * in the layers rail when the change is in the open layer's part.
 */
const canShow = (since: SinceReview | undefined, layer: number | null): since is SinceReview =>
  since !== undefined && since.kept && !since.deleted && isChangedIn(since, layer)

/**
 * A file marked reviewed that changed since opens on that change: its rows from the reviewed
 * version to now. "Full diff" shows it against the base again; the choice is kept per file.
 */
const useSinceFiles = ({ deck, point, branch, since, selected, layer, current }: SinceInput) => {
  const [full, setFull] = useState<ReadonlySet<string>>(new Set())
  const [loaded, setLoaded] = useState<ReadonlyMap<string, RenderedReviewFile | null>>(new Map())
  const asked = useRef(new Set<string>())
  const entry = since.find((one) => one.path === selected)
  const isWanted = canShow(entry, layer) && current !== undefined && !full.has(selected)

  useEffect(() => {
    if (!isWanted || asked.current.has(keyOf(entry, current.blob))) {
      return
    }

    const key = keyOf(entry, current.blob)

    asked.current.add(key)

    const ask = { deck, point, branch, path: entry.path, reviewed: entry.reviewed }

    const load = async () => {
      // Null when the reviewed version is gone after all: the file shows against the base.
      const got = await readSince({ ...ask, blob: current.blob })

      if (got === undefined) {
        asked.current.delete(key)
      } else {
        setLoaded((all) => new Map([...all, [key, got]]))
      }
    }

    void load()
  })

  const found = (file: RenderedReviewFile) => {
    const one = since.find((candidate) => candidate.path === file.path)

    if (!canShow(one, layer)) {
      return null
    }

    // A version not read yet shows the last one read for the file until it comes.
    return loaded.has(keyOf(one, file.blob))
      ? loaded.get(keyOf(one, file.blob))
      : getLastRead(loaded, file.path)
  }

  const modeOf = (path: string): SinceMode | null => {
    const one = since.find((candidate) => candidate.path === path)

    if (
      !canShow(one, layer) ||
      (current?.path === path && current.blob !== '' && found(current) === null)
    ) {
      return null
    }

    return full.has(path) ? 'full' : 'since'
  }

  return {
    modeOf,
    setMode: (path: string, mode: SinceMode) => {
      setFull(
        (all) => new Set(mode === 'full' ? [...all, path] : [...all].filter((one) => one !== path)),
      )
    },
    /** The rows to draw for a file: since review when that is its mode and they are in. */
    swap: (file: RenderedReviewFile) =>
      file.path === selected && modeOf(file.path) === 'since' ? (found(file) ?? file) : file,
    /** The selected file waits for its rows since review rather than flashing the full diff. */
    isWaiting: (path: string) =>
      path === selected &&
      modeOf(path) === 'since' &&
      current !== undefined &&
      found(current) === undefined,
  }
}

/**
 * The branch's files as the review draws them: each with its rows once they are in, and the
 * selected one since review when it changed after it was marked.
 */
export const useShownFiles = (
  { deck, point, branch }: { deck: string; point: string; branch: string },
  { outline, selected, layer }: { outline: ReviewOutline; selected: string; layer: number | null },
) => {
  const files = useReviewFiles({
    deck,
    point,
    branch,
    files: outline.files,
    selected,
    order: outline.order,
  })

  const picked = outline.files.find((file) => file.path === selected)

  const since = useSinceFiles({
    deck,
    point,
    branch,
    since: outline.since,
    selected,
    layer,
    current: picked === undefined ? undefined : files.fileFor(picked),
  })

  return {
    files: outline.files.map((file) => since.swap(files.fileFor(file) ?? file)),
    isFileLoaded: (path: string) => {
      const file = outline.files.find((candidate) => candidate.path === path)

      return file !== undefined && files.fileFor(file) !== undefined && !since.isWaiting(path)
    },
    sinceView: { modeOf: since.modeOf, setMode: since.setMode },
  }
}

export type { SinceMode }
