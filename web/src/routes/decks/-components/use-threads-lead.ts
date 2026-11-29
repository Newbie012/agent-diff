import { useState } from 'react'
import type { RefObject } from 'react'

import { useIsPhone } from '@/hooks/use-is-phone'
import { toPlacedThread } from '@/lib/review-threads'
import { countLeft, getPileSections, makePile, stepSection, stepThread } from '@/lib/threads-first'
import type { ReviewThread } from '@/lib/view-types'

import { onThread, turnPage } from './threads-state'
import type { ReviewPaneProps } from './use-review-model'
import type { useReviewPane } from './use-review-pane'
import { useThreadCode } from './use-thread-code'
import { useThreadsKeys } from './use-threads-keys'

type Pane = ReturnType<typeof useReviewPane>

interface LeadInput {
  props: ReviewPaneProps
  pane: Pane
  paneRef: RefObject<HTMLElement | null>
}

/** A `d` this soon after the cursor moved is the second press of one meant for the thread before. */
const SETTLE_GUARD_MS = 300

/**
 * What the threads view shows: whether it is on, its pile, and the thread under the cursor. Its
 * threads are the panel's, with a settle or a reply shown at once, before adiff answers.
 */
const getView = ({ props, pane }: LeadInput, isPhone: boolean) => {
  const { state } = props
  const pile = state.pile ?? []
  const all = pane.shown.threads
  const found = new Map(all.map((thread) => [thread.id, thread]))

  return {
    // A phone shows one screen at a time and has no room for a second way round.
    isOn: state.lead === 'threads' && !isPhone,
    pile,
    found,
    all,
    current: state.threadAt === null ? undefined : found.get(state.threadAt),
    threads: pile.flatMap((entry) => {
      const thread = found.get(entry.id)

      return thread === undefined ? [] : [thread]
    }),
  }
}

type View = ReturnType<typeof getView>

/** Moving the cursor: the scroll, the panel and the file tree follow, and its answers are read. */
/** When the cursor last moved by a key, in the keyboard events' own time. */
interface Moved {
  at: number
  mark: (stamp: number) => void
}

const getPick =
  ({ props, pane }: LeadInput, moved: Moved) =>
  (id: string | null, stamp: number | null = null) => {
    const { state, setState } = props
    const { threads } = pane.shown
    const thread = threads.find((one) => one.id === id)

    if (id === null || id === state.threadAt) {
      return
    }

    if (stamp !== null) {
      moved.mark(stamp)
    }

    setState(onThread(state, id, { threads, rows: pane.model.rows }))

    if (thread !== undefined && thread.unread > 0) {
      void pane.acts.read(thread)
    }
  }

/** `↵`: the thread in the diff, at its line, or at where it was; `esc` there comes back to it. */
const getShowInDiff =
  ({ pane }: LeadInput, view: View) =>
  (thread: ReviewThread | undefined = view.current) => {
    if (thread === undefined || thread.isAboutBranch) {
      return
    }

    const also = { lead: 'diff' as const, isBackToThreads: true, threadAt: thread.id }

    if (thread.isMovedPast) {
      pane.threadJump.handleShowLayer(thread, also)
    } else {
      pane.threadJump.handleJump(thread, also)
    }
  }

const getActs = (input: LeadInput, { view, moved }: { view: View; moved: Moved }) => {
  const { props, pane, paneRef } = input
  const { threads } = pane.shown
  const at = props.state.threadAt
  const pick = getPick(input, moved)

  const placed = (thread: ReviewThread) =>
    toPlacedThread(thread, {
      point: props.view.id,
      revision: pane.comments.revision,
      comments: pane.comments.live.comments,
    })

  return {
    pick,
    placed,
    showInDiff: getShowInDiff(input, view),
    step: (offset: number, stamp: number) => {
      pick(stepThread(view.pile, { threads, at, offset }), stamp)
    },
    section: (offset: number, stamp: number) => {
      pick(stepSection(view.pile, { threads, at, offset }), stamp)
    },
    /** `d`: settles the thread under the cursor and moves to the next. */
    settle: (stamp: number) => {
      if (view.current === undefined || stamp - moved.at < SETTLE_GUARD_MS) {
        return
      }

      void pane.comments.actions.handleResolve(placed(view.current).root, true)
      pick(stepThread(view.pile, { threads, at: view.current.id, offset: 1 }), stamp)
    },
    reply: () => {
      paneRef.current
        ?.querySelector<HTMLElement>('[data-thread-current] [data-reply-open]')
        ?.click()
    },
    turn: () => {
      props.setState(turnPage(props.state, { threads, rows: pane.model.rows }))
    },
  }
}

type Acts = ReturnType<typeof getActs>

const getKeys = (acts: Acts) =>
  new Map<string, (event: KeyboardEvent) => void>([
    [
      'j',
      (event) => {
        acts.step(1, event.timeStamp)
      },
    ],
    [
      'ArrowDown',
      (event) => {
        acts.step(1, event.timeStamp)
      },
    ],
    [
      'k',
      (event) => {
        acts.step(-1, event.timeStamp)
      },
    ],
    [
      'ArrowUp',
      (event) => {
        acts.step(-1, event.timeStamp)
      },
    ],
    [
      ']',
      (event) => {
        acts.section(1, event.timeStamp)
      },
    ],
    [
      '[',
      (event) => {
        acts.section(-1, event.timeStamp)
      },
    ],
    [
      'd',
      (event) => {
        acts.settle(event.timeStamp)
      },
    ],
    [
      'Enter',
      () => {
        acts.showInDiff()
      },
    ],
    ['R', acts.reply],
  ])

/** The panel as the threads view's index: the pile stays put, and a pick moves the scroll. */
const getPanel = (props: ReviewPaneProps, { view, acts }: { view: View; acts: Acts }) => {
  const pile = getPileSections(props.state.pile)

  return view.isOn && pile !== undefined
    ? {
        pile,
        at: view.current?.id ?? null,
        left: countLeft(view.pile, view.all),
        onPick: (thread: ReviewThread) => {
          acts.pick(thread.id)
        },
      }
    : undefined
}

/** The threads view's cursor, what its keys do, and the code its cards carry. */
const useThreadsLead = (input: LeadInput) => {
  const { props, paneRef } = input
  const [movedAt, setMovedAt] = useState(0)
  const view = getView(input, useIsPhone())
  const code = useThreadCode(props, { threads: view.threads, isOn: view.isOn })

  const moved = {
    at: movedAt,
    mark: (stamp: number) => {
      setMovedAt(stamp)
    },
  }

  const acts = getActs(input, { view, moved })

  useThreadsKeys({
    isOn: view.isOn,
    isZoomed: props.isZoomed,
    isDialogOpen: props.state.dialog !== null,
    paneRef,
    keys: getKeys(acts),
  })

  return {
    ...view,
    ...acts,
    code,
    left: countLeft(view.pile, view.all),
    /** How many threads need you now, which the switch offers before the page turns. */
    waiting: makePile(view.all).length,
    panel: getPanel(props, { view, acts }),
  }
}

type ThreadsLead = ReturnType<typeof useThreadsLead>

export { useThreadsLead }
export type { ThreadsLead }
