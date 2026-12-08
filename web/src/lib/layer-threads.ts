import type { LineMark } from './mark-types.ts'
import { getLayerAt } from './review-tree.ts'
import type { RenderedReview, ReviewLayer, ReviewThread } from './view-types.ts'

/** The stacked layer the rail has open, which reads its own diff; undefined for any other. */
const getStackedLayer = (
  block: Pick<RenderedReview, 'layers'>,
  { isLayered, cursor }: { isLayered: boolean; cursor: string },
) => {
  const at = isLayered ? getLayerAt(cursor) : null
  const layer = at === null ? undefined : block.layers[at]

  return layer?.range === null ? undefined : layer
}

const isSameCommit = (one: string, other: string) =>
  one !== '' && other !== '' && (one.startsWith(other) || other.startsWith(one))

/**
 * A thread written in this stacked layer: by the layer's key when adiff names one, which holds
 * across rewrites, else while the layer still ends where it was written. The sublayers of a ranged
 * ticket share its key, so adiff's `layerAddress` says which of them the thread was written in.
 */
const isWrittenIn = (thread: ReviewThread, layer: ReviewLayer) =>
  layer.range !== null &&
  thread.layerLines !== null &&
  (thread.layerAddress === null || thread.layerAddress === layer.address) &&
  (thread.layerKey === null
    ? isSameCommit(thread.layerAt ?? '', layer.range.at)
    : thread.layerKey === layer.range.key)

/**
 * The threads a diff draws. adiff places every thread at the branch's head, but a stacked layer
 * reads its own diff: there only the threads written in it show, on the lines they were written
 * on, in the file the layer shows now when a rewrite moved theirs. Elsewhere every thread shows
 * where adiff places it.
 */
const getLayerThreads = (
  threads: ReviewThread[],
  layer: ReviewLayer | undefined,
): ReviewThread[] =>
  (layer?.range ?? null) === null
    ? threads
    : threads.flatMap((thread) =>
        thread.layerLines === null || layer === undefined || !isWrittenIn(thread, layer)
          ? []
          : [
              {
                ...thread,
                ...thread.layerLines,
                file: thread.layerFile ?? thread.file,
                isMovedPast: false,
                isOutdated: thread.isLayerOutdated,
              },
            ],
      )

/**
 * A note held in this stacked layer: by key when adiff names one, else by the commit it was at.
 * The sublayers of a ranged ticket share its key, so adiff's `layerAddress` says which one held it.
 */
const isHeldIn = (draft: HeldNote, layer: ReviewLayer) =>
  (draft.layerAddress === undefined || draft.layerAddress === layer.address) &&
  (draft.layerKey === undefined
    ? isSameCommit(draft.layerAt ?? '', layer.range?.at ?? '')
    : draft.layerKey === layer.range?.key)

interface HeldNote {
  file: string
  end: number
  layerAt?: string | undefined
  layerKey?: string | undefined
  layerAddress?: string | undefined
  layerLines?: { end: number } | undefined
}

/**
 * The held notes a diff marks. A note held in a stacked layer marks that layer's diff on the line
 * it was held on, and no other layer's; files mode marks every note where adiff places it.
 */
const getLayerDrafts = <Note extends HeldNote>(
  drafts: readonly Note[],
  layer: ReviewLayer | undefined,
): Note[] =>
  layer?.range === undefined || layer.range === null
    ? [...drafts]
    : drafts.flatMap((draft) =>
        draft.layerLines === undefined || !isHeldIn(draft, layer)
          ? []
          : [{ ...draft, end: draft.layerLines.end }],
      )

/** The gutter's marks for a stacked layer's own threads, on their lines in its diff. */
const getLayerLineMarks = (threads: readonly ReviewThread[]): LineMark[] =>
  threads
    .filter((thread) => thread.state !== 'removed' && !thread.isAboutBranch)
    .map((thread) => ({
      path: thread.file,
      side: thread.side,
      line: thread.end,
      open: thread.isSettled ? 0 : 1,
      settled: thread.isSettled ? 1 : 0,
      stand: thread.stand,
    }))

export { getLayerDrafts, getLayerLineMarks, getLayerThreads, getStackedLayer }
