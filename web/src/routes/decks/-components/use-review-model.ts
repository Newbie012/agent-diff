import { useToast } from '@/components/ui/toast'
import { isPhone } from '@/hooks/use-is-phone'
import type { Extras } from '@/hooks/use-review-extras'
import { getDoneSaid } from '@/lib/layer-done'
import type { LiveState } from '@/lib/live-schema'
import {
  foldReadLayers,
  getLayerAt,
  getLayerGroups,
  getTreeOrder,
  getTreeRows,
  READ_LAYERS,
} from '@/lib/review-tree'
import type { LayerGroup, TreeRow } from '@/lib/review-tree'
import { getFileMark } from '@/lib/thread-stand'
import type { PointView, RenderedReview, RenderedReviewFile, ReviewLayer } from '@/lib/view-types'

import { isLayerOpen, pickRow, showOnPhone } from './review-state'
import type { ReviewState } from './review-state'
import { useReviewMarks } from './use-review-marks'

interface ReviewPaneProps {
  deck: string
  view: PointView
  live: LiveState
  block: RenderedReview
  blockIndex: number
  state: ReviewState
  setState: (next: ReviewState) => void
  isZoomed: boolean
  /** Waits for the read a write brings; `isWhole` reads the whole review at once, as a new base needs. */
  refresh: (isWhole?: boolean) => Promise<void>
  /** Shows the layers adiff answered a mark with until the review is read again. */
  onLayers: (layers: ReviewLayer[] | null) => void
  extras: Extras
  isFileLoaded: (path: string) => boolean
  onToggleZoom: (() => void) | undefined
  onScroll: (section: HTMLElement, file: RenderedReviewFile | null) => void
  onDiffShown: (container: HTMLElement, file: RenderedReviewFile) => void
  /** A file changed since review shows that change, or the full diff, as the reviewer picked. */
  sinceView: {
    modeOf: (path: string) => 'since' | 'full' | null
    setMode: (path: string, mode: 'since' | 'full') => void
  }
}

interface LayoutInput {
  state: ReviewState
  present: string[]
  shown: string[]
  /** In the layers rail, whether a layer lists a file: hiding read files hides read parts. */
  isShownIn: (index: number, path: string) => boolean
}

const NO_GROUPS: LayerGroup[] = []

const getLayout = (block: RenderedReview, { state, present, shown, isShownIn }: LayoutInput) => {
  if (!state.isLayered || block.layers.length === 0) {
    return {
      rows: getTreeRows(shown, state.collapsed),
      order: getTreeOrder(shown),
      groups: NO_GROUPS,
      done: NO_GROUPS,
    }
  }

  const groups = getLayerGroups(block.layers, { present, isShown: isShownIn })
  const here = getLayerAt(state.cursor)

  const isDone = (group: LayerGroup) => block.layers[group.index]?.isDone === true

  // A read layer under the cursor stays in its place among the read ones, which open around it.
  const folded = foldReadLayers(groups, {
    isDone,
    isOpen: (group) => isLayerOpen(state, group.key),
    isReadOpen:
      isLayerOpen(state, READ_LAYERS) ||
      groups.some((group) => group.index === here && isDone(group)),
  })

  return { rows: folded.rows, order: folded.order, groups, done: folded.done }
}

const useReviewModel = (props: ReviewPaneProps) => {
  const { deck, view, block, state, setState, refresh, onLayers } = props
  const marks = useReviewMarks({ deck, point: view.id, block, refresh, onLayers })
  const toast = useToast()

  const shownIn = (next: ReviewState) =>
    next.isHidingReviewed
      ? block.order.filter((path) => !marks.isReviewed(path) || path === next.selected)
      : block.order

  const layoutOf = (next: ReviewState) =>
    getLayout(block, {
      state: next,
      present: block.order,
      shown: shownIn(next),
      isShownIn: (index, path) =>
        !next.isHidingReviewed || path === next.selected || !marks.isPartRead(index, path),
    })

  const { rows, order, groups, done } = layoutOf(state)

  const layerOf = (path: string) =>
    Math.max(
      0,
      block.layers.findIndex((layer) => layer.files.includes(path)),
    )

  // Every file, read layers unfolded, so the position is in the whole walk.
  const everything = layoutOf({
    ...state,
    isHidingReviewed: false,
    layerOpen: { ...state.layerOpen, [READ_LAYERS]: true },
  }).order

  const at = everything.indexOf(state.isLayered ? state.cursor : state.selected)

  return {
    marks,
    rows,
    order,
    groups,
    done,
    hasLayers: block.layers.length > 0,
    rowsFor: (next: ReviewState): TreeRow[] => layoutOf(next).rows,
    layerOf,
    /** Whether a file reads as reviewed: in the layers rail, the open layer's part of it. */
    isReadHere: (path: string) => {
      const open = state.isLayered ? getLayerAt(state.cursor) : null

      return open === null ? marks.isReviewed(path) : marks.isReadIn(open, path)
    },
    /** Marks a file reviewed or not, and names the layer when adiff's answer calls it newly read. */
    toggleReviewed: async (path: string, layer: number | null) => {
      const before = block.layers
      const after = await marks.toggle(path, layer)
      const said = getDoneSaid(before, { after, index: layer ?? layerOf(path) })

      if (said !== null) {
        toast.add(said)
      }
    },
    position: at === -1 ? 0 : at + 1,
    /** How many places the walk has, for "3 of 40". */
    total: everything.length,
    /** How many files adiff counts to review, for "12 of 30 reviewed". */
    reviewTotal: block.total,
    files: new Map(block.files.map((file) => [file.path, file])),
    getThreads: (path: string) => getFileMark(block.fileMarks, path),
    /** Opens a file from the panel, search or a type's definition: on a phone, over them. */
    handleOpen: (path: string) => {
      const opened = { ...state, selected: path, cursor: `file:${path}`, row: 0, anchor: null }

      setState(isPhone() ? showOnPhone(opened) : opened)
    },
    handlePick: (row: TreeRow) => {
      const picked = pickRow(state, row)

      setState(row.kind === 'file' && isPhone() ? showOnPhone(picked) : picked)
    },
  }
}

export { useReviewModel }
export type { ReviewPaneProps }
