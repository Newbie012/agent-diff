import { foldReadLayers, getEntryGroups, getLayerGroups, getRailEntries } from '@/lib/review-rail'
import type { LayerGroup, RailEntry } from '@/lib/review-rail'
import { getLayerAt, getTreeOrder, getTreeRows, READ_LAYERS } from '@/lib/review-tree'
import type { RenderedReview } from '@/lib/view-types'

import { isEntryOpen, isLayerOpen } from './review-state'
import type { ReviewState } from './review-state'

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

/** The layer the rail has open, from 0: the cursor's, while the review reads by layers. */
const getRailLayer = (state: ReviewState) => (state.isLayered ? getLayerAt(state.cursor) : null)

/** Every file in the walk, read layers unfolded, so a position counts in the whole of it. */
const openEveryLayer = (state: ReviewState): ReviewState => ({
  ...state,
  isHidingReviewed: false,
  layerOpen: { ...state.layerOpen, [READ_LAYERS]: true },
})

export { getLayout, getRailLayer, openEveryLayer }
