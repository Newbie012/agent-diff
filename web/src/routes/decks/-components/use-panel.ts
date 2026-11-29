import { useState } from 'react'
import type { RefObject } from 'react'

import { isPhone } from '@/hooks/use-is-phone'
import type { ThreadSection } from '@/lib/mark-types'
import { FOLDED_SECTIONS, getEntryKey, getPanelSections, isReadInPanel } from '@/lib/review-panel'
import type { PanelEntry, PanelSection } from '@/lib/review-panel'
import { toPlacedThread } from '@/lib/review-threads'
import type { RenderedReview, ReviewThread } from '@/lib/view-types'

import { usePanelKeys } from './use-panel-keys'
import type { Shown, useReviewActs } from './use-review-acts'
import type { useReviewComments } from './use-review-comments'

type Acts = ReturnType<typeof useReviewActs>
type Comments = ReturnType<typeof useReviewComments>

interface ReviewPanelProps {
  deck: string
  point: string
  block: RenderedReview
  shown: Shown
  isTheirs: boolean
  acts: Acts
  comments: Comments
  /** Whether the review reads in layers, and the layer the rail has open, from 0. */
  isLayered: boolean
  railLayer: number | null
  /** Takes the diff to a thread drawn on a line, in its layer. */
  onJump: (thread: ReviewThread) => void
  /** Opens the layer a thread with no line was read in. */
  onShowLayer: (thread: ReviewThread) => void
  /** `esc`: the keys go back to the diff. */
  onLeave: () => void
  /** A card opens in the panel: the diff lets go of its cursor, so one Settle is filled. */
  onCardOpen: () => void
  /** In the threads view the panel is its index: the pile stays put and a pick moves the scroll. */
  threads?: PanelThreads | undefined
}

interface PanelThreads {
  /** The section each pile thread stood in when the page turned. */
  pile: ReadonlyMap<string, ThreadSection>
  at: string | null
  left: number
  onPick: (thread: ReviewThread) => void
}

interface PanelList {
  /** The row the panel's cursor is on, by entry key. */
  cursor: string | null
  /** The thread with no line whose card is open under its row. */
  open: string | null
  folds: Readonly<Record<string, boolean>>
}

/** A thread as the comment card draws it, with any reply still on its way to adiff. */
const getPlaced = (thread: ReviewThread, props: ReviewPanelProps) =>
  toPlacedThread(thread, {
    point: props.point,
    revision: props.comments.revision,
    comments: props.comments.live.comments,
  })

const flatten = (sections: PanelSection[]) =>
  sections.filter((section) => !FOLDED_SECTIONS.has(section.key)).flatMap((one) => one.entries)

/** What picking a row does: the diff goes to a thread on a line; the rest open in the panel. */
const usePanelList = (props: ReviewPanelProps) => {
  const [list, setList] = useState<PanelList>({ cursor: null, open: null, folds: {} })
  const [sheet, setSheet] = useState<{ id: string; isReplying: boolean } | null>(null)

  const read = (thread: ReviewThread) => {
    if (thread.unread > 0) {
      void props.acts.read(thread)
    }
  }

  const openOnPhone = (thread: ReviewThread, key: string) => {
    setList({ ...list, cursor: key })
    setSheet({ id: thread.id, isReplying: false })
    read(thread)
  }

  const goThread = (thread: ReviewThread, { key, isInPanel, isWalking }: GoThread) => {
    if (isPhone()) {
      openOnPhone(thread, key)

      return
    }

    if (isInPanel) {
      props.onCardOpen()

      setList({
        ...list,
        cursor: key,
        open: isWalking || list.open !== thread.id ? thread.id : null,
      })

      read(thread)

      return
    }

    setList({ ...list, cursor: key, open: null })
    props.onJump(thread)
  }

  const go = (entry: PanelEntry, isWalking: boolean) => {
    const key = getEntryKey(entry)

    if (entry.kind === 'thread' && props.threads?.pile.has(entry.thread.id) === true) {
      setList({ ...list, cursor: key, open: null })
      props.threads.onPick(entry.thread)

      return
    }

    if (entry.kind === 'thread') {
      goThread(entry.thread, { key, isInPanel: isReadInPanel(entry), isWalking })
    } else {
      setList({ ...list, cursor: key, open: null })
    }
  }

  return { list, setList, sheet, setSheet, go, read }
}

interface GoThread {
  key: string
  isInPanel: boolean
  isWalking: boolean
}

type PanelState = ReturnType<typeof usePanelList>

/** The panel's sections, its list state and its keys. */
const usePanel = (props: ReviewPanelProps, panelRef: RefObject<HTMLElement | null>) => {
  const sections = getPanelSections({
    ...props.shown,
    isTheirs: props.isTheirs,
    pile: props.threads?.pile,
  })

  const flat = flatten(sections)
  const { actions } = props.comments
  const listed = usePanelList(props)

  // In the threads view the cursor is the scroll's: one thread is under it, in both places.
  const state =
    props.threads === undefined
      ? listed
      : { ...listed, list: { ...listed.list, cursor: props.threads.at, open: null } }

  const settle = (thread: ReviewThread) => {
    void actions.handleResolve(getPlaced(thread, props).root, !thread.isSettled)
  }

  usePanelKeys(panelRef, { flat, state, props, settle })

  return { sections, flat, actions, state }
}

export { getPlaced, usePanel }
export type { PanelList, PanelState, PanelThreads, ReviewPanelProps }
