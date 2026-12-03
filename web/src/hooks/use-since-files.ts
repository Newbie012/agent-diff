import { useEffect, useRef, useState } from 'react'

import { getLayerAsk, useLayerFiles } from '@/hooks/use-layer-files'
import { getLastRead, useReviewFiles } from '@/hooks/use-review-files'
import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { withReadBlocks } from '@/lib/read-blocks'
import { setSinceMode } from '@/lib/review-prefs-store'
import type { SinceMode } from '@/lib/review-prefs-store'
import { loadSinceFile } from '@/lib/review-read.functions'
import { getMechanicalKinds, isChangedIn } from '@/lib/since-review'
import type { RenderedReviewFile, ReviewLayer, ReviewOutline, SinceReview } from '@/lib/view-types'

interface SinceInput {
  place: string
  branch: string
  since: SinceReview[]
  selected: string
  /** The open layer in the layers rail, from 0, else null. */
  layer: number | null
  /** The selected file as the branch shows it, once its rows are in. */
  current: RenderedReviewFile | undefined
  /** Files that open on their full diff until the reader picks: a stack's partly read files. */
  opensFull?: (path: string) => boolean
}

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
 * version to now. "Full diff" shows it against the base again; the choice is the viewer's, kept
 * for every file and every review until picked again.
 */
const useSinceFiles = ({
  place,
  branch,
  since,
  selected,
  layer,
  current,
  opensFull = () => false,
}: SinceInput) => {
  const { sinceMode } = useReviewPrefs()
  const [loaded, setLoaded] = useState<ReadonlyMap<string, RenderedReviewFile | null>>(new Map())
  const asked = useRef(new Set<string>())

  const isFull = (path: string) => (sinceMode ?? (opensFull(path) ? 'full' : 'since')) === 'full'

  const entry = since.find((one) => one.path === selected)
  const isWanted = canShow(entry, layer) && current !== undefined && !isFull(selected)

  useEffect(() => {
    if (!isWanted || asked.current.has(keyOf(entry, current.blob))) {
      return
    }

    const key = keyOf(entry, current.blob)

    asked.current.add(key)

    const ask = {
      place,
      branch,
      path: entry.path,
      reviewed: entry.reviewed,
      layer: entry.layer,
    }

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

    return isFull(path) ? 'full' : 'since'
  }

  return {
    modeOf,
    setMode: setSinceMode,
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
 * A partly read file opens on its full diff, which its new-block count is about, unless every
 * change since the version read is a rename or an import: then the change since shows only those.
 */
const opensOnBlocks = (layer: ReviewLayer, path: string) =>
  layer.partly.some((one) => one.path === path) &&
  getMechanicalKinds(layer.since.find((one) => one.path === path)) === null

/**
 * The files a stacked layer shows: its own diff's, each with its rows once in, over the branch's.
 * A file only the layer changes joins them. Each has its blob at the layer's ref, which a mark in
 * the layer is made on.
 */
const withLayerFiles = (
  branchFiles: RenderedReviewFile[],
  own: readonly RenderedReviewFile[],
): RenderedReviewFile[] => {
  const inBranch = new Set(branchFiles.map((file) => file.path))
  const byPath = new Map(own.map((file) => [file.path, file]))

  return [
    ...branchFiles.map((file) => byPath.get(file.path) ?? file),
    ...own.filter((file) => !inBranch.has(file.path)),
  ]
}

/** A stacked layer's own files, each with its rows once in; none while no stacked layer is open. */
const useStackedFiles = (
  { place, branch }: { place: string; branch: string },
  { open, selected }: { open: ReviewLayer | undefined; selected: string },
) => {
  const ask = getLayerAsk(open)
  const metas = useLayerFiles({ place, branch, ask })

  const own = useReviewFiles({
    place,
    branch,
    files: metas ?? [],
    selected: ask === null ? '' : selected,
    order: open?.files ?? [],
    layer: ask,
  })

  const { isReadDimmed } = useReviewPrefs()

  const partlyOf = (path: string) =>
    isReadDimmed ? open?.partly.find((one) => one.path === path) : undefined

  return {
    files: (metas ?? []).map((file) =>
      withReadBlocks(own.fileFor(file) ?? file, partlyOf(file.path)),
    ),
    fileFor: (path: string) => {
      const meta = metas?.find((candidate) => candidate.path === path)

      return meta === undefined ? undefined : own.fileFor(meta)
    },
    isLoaded: (path: string) => {
      const meta = metas?.find((candidate) => candidate.path === path)

      return meta !== undefined && own.fileFor(meta) !== undefined
    },
  }
}

/**
 * The branch's files as the review draws them: each with its rows once in, and the selected one
 * since review when it changed after it was marked. In a stacked layer, that layer's own diff.
 */
export const useShownFiles = (
  { place, branch }: { place: string; branch: string },
  { outline, selected, layer }: { outline: ReviewOutline; selected: string; layer: number | null },
) => {
  const open = layer === null ? undefined : outline.layers[layer]
  const isRanged = open !== undefined && open.range !== null
  const stacked = useStackedFiles({ place, branch }, { open, selected })

  const files = useReviewFiles({
    place,
    branch,
    files: outline.files,
    selected: isRanged ? '' : selected,
    order: outline.order,
  })

  const picked = outline.files.find((file) => file.path === selected)
  const branchPicked = picked === undefined ? undefined : files.fileFor(picked)

  const since = useSinceFiles({
    place,
    branch,
    since: isRanged ? open.since : outline.since,
    selected,
    layer,
    current: isRanged ? stacked.fileFor(selected) : branchPicked,
    opensFull: (path) => isRanged && opensOnBlocks(open, path),
  })

  const branchFiles = outline.files.map((file) =>
    isRanged ? (files.fileFor(file) ?? file) : since.swap(files.fileFor(file) ?? file),
  )

  return {
    files: isRanged
      ? withLayerFiles(
          branchFiles,
          stacked.files.map((file) => since.swap(file)),
        )
      : branchFiles,
    isFileLoaded: (path: string) => {
      if (isRanged && open.files.includes(path)) {
        return stacked.isLoaded(path) && !since.isWaiting(path)
      }

      const file = outline.files.find((candidate) => candidate.path === path)

      return file !== undefined && files.fileFor(file) !== undefined && !since.isWaiting(path)
    },
    sinceView: { modeOf: since.modeOf, setMode: since.setMode },
  }
}
