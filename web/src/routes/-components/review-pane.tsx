import { useRef } from 'react'

import { ReviewDialogs } from './review-dialogs'
import { ListenedHeader } from './review-listener'
import { LeadSwitch, ReviewMiddle } from './review-middle'
import { PanelFor } from './review-panel'
import { PhoneBar, usePhone, usePhoneFailures } from './review-phone'
import { ReviewRail } from './review-rail'
import type { ReviewPaneProps } from './use-review-model'
import { useReviewPane } from './use-review-pane'
import { useThreadsLead } from './use-threads-lead'

const ReviewPane = (props: ReviewPaneProps) => {
  const { block, state, setState } = props
  const paneRef = useRef<HTMLElement>(null)
  const pane = useReviewPane(props, paneRef)
  const lead = useThreadsLead({ props, pane, paneRef })
  const handleTurn = lead.turn

  const { phone, view, swipe, backRef, handleBarScroll } = usePhone(props, pane)

  // A wide screen says what did not happen over the diff; a phone says it on any screen.
  usePhoneFailures([pane.comments, pane.model.marks, pane.acts])

  return (
    <section
      aria-label={`Review of ${block.branch}`}
      className='flex size-full min-h-0 flex-col overflow-clip bg-wash outline-none'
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
        phone={phone}
        pull={props.extras.pull}
        reviewedCount={pane.model.reviewedCount}
        model={phone.listener}
        total={pane.model.reviewTotal}
      />
      <div
        className={`relative min-h-0 flex-1 ${state.isPanelOpen ? 'review-columns-panel' : 'review-columns'}`}
        data-phone-step={props.steps.turn}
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
      <ReviewDialogs onJump={pane.jump.handleJump} phone={phone} props={props} />
    </section>
  )
}

export { ReviewPane }
