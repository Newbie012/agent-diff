import { useToast } from '@/components/ui/toast'
import { isPhone } from '@/hooks/use-is-phone'
import type { Extras } from '@/hooks/use-review-extras'
import { getDoneSaid } from '@/lib/layer-done'
import type { LiveState } from '@/lib/live-schema'
import { foldReadLayers, getEntryGroups, getLayerGroups, getRailEntries } from '@/lib/review-rail'
import type { LayerGroup, RailEntry } from '@/lib/review-rail'
import { getLayerAt, getTreeOrder, getTreeRows, READ_LAYERS } from '@/lib/review-tree'
import type { TreeRow } from '@/lib/review-tree'
import { getFileMark } from '@/lib/thread-stand'
import type { LayerFields, PointView, RenderedReview, RenderedReviewFile } from '@/lib/view-types'

import { isEntryOpen, isLayerOpen, pickRow, showOnPhone } from './review-state'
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
  onLayers: (told: LayerFields | null) => void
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

const NO_ENTRIES: RailEntry[] = []

/** A ticket is read once adiff calls every sublayer read; only then does it fold away. */
const isEntryDone = (block: RenderedReview, entry: RailEntry) =>
  entry.kind === 'ticket'
    ? block.tickets.find((ticket) => ticket.number === entry.number)?.isDone === true
    : block.layers[entry.index]?.isDone === true

const getLayout = (block: RenderedReview, { state, present, shown, isShownIn }: LayoutInput) => {
  if (!state.isLayered || block.layers.length === 0) {
    return {
      rows: getTreeRows(shown, state.collapsed),
      order: getTreeOrder(shown),
      groups: NO_GROUPS,
      entries: NO_ENTRIES,
      done: NO_ENTRIES,
    }
  }

  const groups = getLayerGroups(block.layers, { present, isShown: isShownIn })
  const entries = getRailEntries(groups, block.tickets)
  const here = getLayerAt(state.cursor)

  const isDone = (entry: RailEntry) => isEntryDone(block, entry)

  // A read entry under the cursor stays in its place among the read ones, which open around it.
  const folded = foldReadLayers(entries, {
    isDone,
    isOpen: (entry) => isEntryOpen(state, entry),
    isReadOpen:
      isLayerOpen(state, READ_LAYERS) ||
      entries.some(
        (entry) => isDone(entry) && getEntryGroups(entry).some((group) => group.index === here),
      ),
  })

  return { rows: folded.rows, order: folded.order, groups, entries, done: folded.done }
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

  const { rows, order, groups, entries, done } = layoutOf(state)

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
    entries,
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
      const before = { layers: block.layers, tickets: block.tickets }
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
      const picked = pickRow(state, row, entries)

      setState(row.kind === 'file' && isPhone() ? showOnPhone(picked) : picked)
    },
  }
}

export { useReviewModel }
export type { ReviewPaneProps }
