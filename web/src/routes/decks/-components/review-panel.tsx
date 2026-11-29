import { useRef } from 'react'
import type { RefObject } from 'react'

import { getHeadline } from '@/lib/panel-headline'
import { FOLDED_SECTIONS } from '@/lib/review-panel'
import { getLayerAt } from '@/lib/review-tree'

import { Button, EmptyPanel, Headline, PanelKeys } from './panel-parts'
import { FoldedSection, Section } from './panel-sections'
import { ThreadSheet } from './phone-thread'
import { getPlaced, usePanel } from './use-panel'
import type { ReviewPanelProps } from './use-panel'
import type { ReviewPaneProps } from './use-review-model'
import type { useReviewPane } from './use-review-pane'

type Panel = ReturnType<typeof usePanel>

/** Sending what you hold is filled, since it sends; settling what is read is outlined. */
const Footer = ({ props }: { props: ReviewPanelProps }) => {
  // Scrolling past a card is not reading it, so the threads view offers no settling of what is read.
  const readAnswered =
    props.threads === undefined
      ? props.shown.threads.filter((thread) => thread.isSettleable).length
      : 0

  const held = props.shown.drafts.length

  if (readAnswered === 0 && held === 0) {
    return null
  }

  return (
    <div className='flex animate-enter flex-wrap gap-2 border-t border-border px-2.5 py-2 max-md:px-4'>
      {held > 0 ? (
        <Button
          hint='C'
          isFilled
          label={`Send ${String(held)}${props.isTheirs ? ' to the pull request' : ''}`}
          onClick={() => {
            void props.acts.sendDrafts()
          }}
        />
      ) : null}
      {readAnswered > 0 ? (
        <Button
          hint='D'
          label={`Settle ${String(readAnswered)} read`}
          onClick={() => {
            void props.acts.settleRead()
          }}
        />
      ) : null}
    </div>
  )
}

/**
 * On a phone a tap opens the thread as a sheet over the list. Settle sits beside Reply while the
 * thread stands answered or asked; a reply keeps the sheet on the thread, and Next moves on.
 */
const PanelSheet = ({ props, panel }: { props: ReviewPanelProps; panel: Panel }) => {
  const { state, flat, actions } = panel
  const threads = flat.flatMap((entry) => (entry.kind === 'thread' ? [entry.thread] : []))
  const thread = threads.find((one) => one.id === state.sheet?.id)

  if (thread === undefined) {
    return null
  }

  return (
    <ThreadSheet
      canSettle={thread.stand === 'answered' || thread.stand === 'asked'}
      isOpen
      isReplying={state.sheet?.isReplying === true}
      onClose={() => {
        state.setSheet(null)
      }}
      onNext={() => {
        const next = threads[threads.indexOf(thread) + 1]

        state.setSheet(next === undefined ? null : { id: next.id, isReplying: false })

        if (next !== undefined) {
          state.read(next)
        }
      }}
      onReply={(isReplying) => {
        state.setSheet({ id: thread.id, isReplying })
      }}
      props={{
        deck: props.deck,
        thread: getPlaced(thread, props),
        live: props.comments.live,
        revision: props.comments.revision,
        actions,
      }}
    />
  )
}

const ReviewPanel = (props: ReviewPanelProps) => {
  const panelRef = useRef<HTMLElement>(null)
  const panel = usePanel(props, panelRef)

  const headline = getHeadline({
    counts: props.block.threadCounts,
    remarks: props.shown.remarks,
    drafts: props.shown.drafts,
    isTheirs: props.isTheirs,
  })

  // The threads view counts one thing, the same in the header, here and at the end of the scroll.
  const said =
    props.threads === undefined
      ? headline
      : { title: `${String(props.threads.left)} left`, rest: '' }

  return (
    <aside
      aria-label='Review'
      className='flex min-h-0 flex-col outline-none'
      data-review-panel
      ref={panelRef}
      tabIndex={-1}
    >
      <Headline said={said} />
      <div className='relative flex min-h-0 flex-1 flex-col'>
        <PanelKeys />
        <div className='min-h-0 flex-1 overflow-auto pb-3'>
          {panel.sections.length === 0 ? <EmptyPanel /> : null}
          {panel.sections.map((section) =>
            FOLDED_SECTIONS.has(section.key) ? (
              <FoldedSection
                key={section.key}
                props={props}
                section={section}
                state={panel.state}
              />
            ) : (
              <Section
                actions={panel.actions}
                key={section.key}
                props={props}
                section={section}
                state={panel.state}
              />
            ),
          )}
        </div>
      </div>
      <Footer props={props} />
      <PanelSheet panel={panel} props={props} />
    </aside>
  )
}

/** The panel as the review pane holds it: picking a thread jumps there, `esc` gives the diff the keys. */
const PanelFor = ({
  props,
  pane,
  paneRef,
  lead,
}: {
  props: ReviewPaneProps
  pane: ReturnType<typeof useReviewPane>
  paneRef: RefObject<HTMLElement | null>
  /** The threads view, whose index the panel is while it fills the middle. */
  lead: {
    isOn: boolean
    panel: ReviewPanelProps['threads']
    showInDiff: ReviewPanelProps['onJump']
  }
}) => {
  const { state, setState } = props

  const handleCardOpen = () => {
    setState({ ...state, focus: 'tree' })
  }

  // `esc` in a diff opened from the threads view goes back to the threads, wherever the keys were.
  const handleLeave = () => {
    setState(
      state.isBackToThreads
        ? { ...state, lead: 'threads', isBackToThreads: false }
        : { ...state, focus: 'diff' },
    )

    paneRef.current?.focus({ preventScroll: true })
  }

  return (
    <ReviewPanel
      acts={pane.acts}
      block={props.block}
      comments={pane.comments}
      deck={props.deck}
      isLayered={state.isLayered}
      isTheirs={props.extras.pull?.theirs === true}
      onJump={lead.isOn ? lead.showInDiff : pane.threadJump.handleJump}
      onCardOpen={handleCardOpen}
      onLeave={handleLeave}
      onShowLayer={pane.threadJump.handleShowLayer}
      point={props.view.id}
      railLayer={state.isLayered ? getLayerAt(state.cursor) : null}
      shown={pane.shown}
      threads={lead.panel}
    />
  )
}

export { PanelFor, ReviewPanel }
