import { useToast } from '@/components/ui/toast'
import { isPhone } from '@/hooks/use-is-phone'
import type { Extras } from '@/hooks/use-review-extras'
import { getDoneSaid } from '@/lib/layer-done'
import type { LiveState } from '@/lib/review-schema'
import { getFileMark } from '@/lib/thread-stand'
import type { LayerFields, RenderedReview, RenderedReviewFile } from '@/lib/view-types'

import { getLayout, getMarkLayer, getShownLayer, openEveryLayer } from './review-layout'
import { pickRow, showOnPhone } from './review-state'
import type { PhoneView, ReviewState } from './review-state'
import { useReviewMarks } from './use-review-marks'

/** Where a phone's reader stands, as one history entry: the screen, and the sheet over it. */
interface PhoneStep {
  view: PhoneView
  dialog: ReviewState['dialog']
}

/**
 * The phone's history entry on show with the step back is to, and which way the screen last
 * moved: pushed in, slid back, or still on the first draw and when the browser drew the move.
 */
interface PhoneSteps {
  turn: 'forward' | 'back' | 'still'
  entry: { step: PhoneStep; behind: PhoneStep | null } | null
}

interface ReviewPaneProps {
  place: string
  block: RenderedReview
  state: ReviewState
  setState: (next: ReviewState) => void
  /** The phone's history entry and which way its screen last moved (`usePhoneSteps`). */
  steps: PhoneSteps
  /** Waits for the read a write brings; `isWhole` reads the whole review at once, as a new base needs. */
  refresh: (isWhole?: boolean) => Promise<void>
  /** Shows the layers adiff answered a mark with until the review is read again. */
  onLayers: (told: LayerFields | null) => void
  extras: Extras
  isFileLoaded: (path: string) => boolean
  onScroll: (section: HTMLElement, file: RenderedReviewFile | null) => void
  onDiffShown: (container: HTMLElement, file: RenderedReviewFile) => void
  /** A file changed since review shows that change, or the full diff, as the reviewer picked. */
  sinceView: {
    modeOf: (path: string) => 'since' | 'full' | null
    setMode: (mode: 'since' | 'full') => void
  }
}

/**
 * How many files adiff counts to review, and how many read as reviewed, for "12 of 30 reviewed".
 * In a stack's layers rail a file counts once per layer that changes it, as `review progress`'s
 * `stack` counts them; elsewhere the branch's files count. The reviewer's marks on their way are
 * laid over adiff's in both.
 */
const getReviewProgress = (
  block: ReviewPaneProps['block'],
  state: ReviewPaneProps['state'],
  marks: { count: number; stackCount: number },
) => {
  const stack = state.isLayered ? block.stackProgress : null

  return stack === null
    ? { reviewTotal: block.total, reviewedCount: marks.count }
    : { reviewTotal: stack.total, reviewedCount: marks.stackCount }
}

const useReviewModel = (props: ReviewPaneProps & { live: LiveState }) => {
  const { place, block, state, setState, refresh, onLayers } = props
  const marks = useReviewMarks({ place, block, refresh, onLayers })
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
  const everything = layoutOf(openEveryLayer(state)).order

  const at = everything.indexOf(state.isLayered ? state.cursor : state.selected)

  return {
    marks,
    rows,
    order,
    groups,
    entries,
    done,
    hasLayers: block.layers.length > 0,
    rowsFor: (next: ReviewState) => layoutOf(next).rows,
    layerOf,
    /** Whether a file reads as reviewed: in the layers rail, the open layer's part of it. */
    isReadHere: (path: string) => {
      const open = getShownLayer(state, block.layers)

      return open === null ? marks.isReviewed(path) : marks.isReadIn(open, path)
    },
    /** Marks a file reviewed or not, and names the layer when adiff's answer calls it newly read. */
    toggleReviewed: async (path: string, layer: number | null) => {
      const before = { layers: block.layers, tickets: block.tickets }
      const named = getMarkLayer(layer, path, block.layers)
      const after = await marks.toggle(path, named)
      const said = getDoneSaid(before, { after, index: named ?? layerOf(path) })

      if (said !== null) {
        toast.add(said)
      }
    },
    position: at === -1 ? 0 : at + 1,
    /** How many places the walk has, for "3 of 40". */
    total: everything.length,
    ...getReviewProgress(block, state, marks),
    files: new Map(block.files.map((file) => [file.path, file])),
    getThreads: (path: string) => getFileMark(block.fileMarks, path),
    /** Opens a file from the panel, search or a type's definition: on a phone, over them. */
    handleOpen: (path: string) => {
      const opened = {
        ...state,
        selected: path,
        cursor: `file:${path}`,
        row: 0,
        anchor: null,
        dialog: null,
      }

      setState(isPhone() ? showOnPhone(opened) : opened)
    },
    handlePick: (row: Parameters<typeof pickRow>[1]) => {
      const picked = pickRow(state, row, entries)

      setState(row.kind === 'file' && isPhone() ? showOnPhone(picked) : picked)
    },
  }
}

export { useReviewModel }
export type { PhoneStep, PhoneSteps, ReviewPaneProps }
