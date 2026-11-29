import { useRef } from 'react'

import { ReviewDialogs } from './review-dialogs'
import { ListenedHeader } from './review-listener'
import { LeadSwitch, ReviewMiddle } from './review-middle'
import { PanelFor } from './review-panel'
import { PhoneBar, usePhone } from './review-phone'
import { ReviewRail } from './review-rail'
import type { ReviewPaneProps } from './use-review-model'
import { useReviewPane } from './use-review-pane'
import { useThreadsLead } from './use-threads-lead'

const FRAMED = 'review-height rounded-md border border-border max-md:rounded-none max-md:border-0'

const ReviewPane = (props: ReviewPaneProps) => {
  const { block, state, setState, isZoomed, onToggleZoom } = props
  const paneRef = useRef<HTMLElement>(null)
  const pane = useReviewPane(props, paneRef)
  const lead = useThreadsLead({ props, pane, paneRef })
  const handleTurn = lead.turn

  const { phone, view, swipe, backRef, handleBarScroll } = usePhone(props, pane)

  return (
    <section
      aria-label={`Review of ${block.branch}`}
      // A slide frames the review; the page and the zoom give it the whole window.
      className={`flex min-h-0 flex-col overflow-clip bg-wash outline-none ${isZoomed ? 'size-full' : FRAMED}`}
      data-owns-keys
      onScrollCapture={(event) => {
        props.onScroll(event.currentTarget, pane.selection === null ? null : (pane.file ?? null))
        handleBarScroll(event.target)
      }}
      ref={paneRef}
      tabIndex={-1}
    >
      <ListenedHeader
        block={block}
        isZoomed={isZoomed}
        lead={
          <LeadSwitch
            isThreads={lead.isOn}
            left={lead.isOn ? lead.left : lead.waiting}
            onTurn={handleTurn}
          />
        }
        onBase={() => {
          setState({ ...state, dialog: 'base' })
        }}
        onKeys={() => {
          setState({ ...state, dialog: 'keys' })
        }}
        onToggleZoom={onToggleZoom}
        phone={phone}
        pull={props.extras.pull}
        reviewedCount={pane.model.marks.count}
        model={phone.listener}
        total={pane.model.reviewTotal}
      />
      <div
        className={`relative min-h-0 flex-1 ${state.isPanelOpen ? 'review-columns-panel' : 'review-columns'}`}
        data-phone-view={view}
        onTouchEnd={swipe.handleTouchEnd}
        onTouchStart={swipe.handleTouchStart}
        ref={backRef}
      >
        <ReviewRail
          block={block}
          model={pane.model}
          acts={pane.acts}
          setState={setState}
          state={state}
        />
        <ReviewMiddle lead={lead} onPress={phone.handlePress} pane={pane} props={props} />
        {state.isPanelOpen ? (
          <PanelFor lead={lead} pane={pane} paneRef={paneRef} props={props} />
        ) : null}
      </div>
      <PhoneBar {...phone} />
      <ReviewDialogs onOpen={pane.handleOpen} phone={phone} props={props} />
    </section>
  )
}

export { ReviewPane }
