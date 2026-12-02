import type { useKeepInView } from '@/hooks/use-keep-in-view'
import type { LayerGroup, RailEntry } from '@/lib/review-rail'
import type { RenderedReview, RenderedReviewFile } from '@/lib/view-types'

import type { ReviewState } from './review-state'

interface LayersViewProps {
  block: RenderedReview
  groups: LayerGroup[]
  /** The numbered entries: plain layers, and tickets holding their parts. */
  entries: RailEntry[]
  done: RailEntry[]
  files: ReadonlyMap<string, RenderedReviewFile>
  state: ReviewState
  isReadIn: (layer: number, path: string) => boolean
  onPickLayer: (key: string) => void
  onPickFile: (key: string, path: string) => void
  onReorder: () => void
  /** A new order was asked for and has not arrived yet. */
  isReorderAsked: boolean
  onAllLayers: () => void
  /** Whether the list is on screen: a phone shows one screen at a time. */
  isShown: boolean
}

type Register = ReturnType<typeof useKeepInView>['register']

/** Where the reader is: a layer, by its index, or a ticket's own row, and the ticket around it. */
interface Here {
  index: number | null
  ticket: number | null
}

export type { Here, LayersViewProps, Register }
