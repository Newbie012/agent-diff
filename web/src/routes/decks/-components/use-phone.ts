import { useEdgeBack } from '@/hooks/use-edge-back'
import { useReviewListener } from '@/hooks/use-review-listener'
import { tapHaptic } from '@/lib/haptic'
import { getBadgeCount } from '@/lib/panel-headline'

import type { PhoneProps } from './review-phone'
import { getPhoneView, goPhoneBack } from './review-state'
import { useFileSwipe } from './use-file-swipe'
import { getNextUnreviewed, useBarOnScroll } from './use-phone-bar'
import type { ReviewPaneProps } from './use-review-model'
import type { useReviewPane } from './use-review-pane'

/** The phone's props, the screen it shows, and the swipe between files on the diff. */
const usePhone = (props: ReviewPaneProps, pane: ReturnType<typeof useReviewPane>) => {
  const { block, state, setState } = props
  const view = getPhoneView(state)

  const listener = useReviewListener({
    deck: props.deck,
    point: props.view.id,
    branch: block.branch,
  })

  const bar = useBarOnScroll(view)

  const swipe = useFileSwipe((offset) => {
    if (view === 'diff') {
      tapHaptic()
      pane.press(offset === 1 ? ']' : '[')
    }
  })

  const handleBack = () => {
    pane.selection?.handleCancel()
    setState(goPhoneBack(state))
  }

  const backRef = useEdgeBack(
    view === 'files' ? null : { shown: view, back: getPhoneView(goPhoneBack(state)) },
    handleBack,
  )

  const phone: PhoneProps = {
    block,
    state,
    file: pane.file,
    position: pane.model.position,
    total: pane.model.total,
    reviewTotal: pane.model.reviewTotal,
    reviewedCount: pane.model.marks.count,
    isReviewed: pane.model.marks.isReviewed(state.selected),
    hasLayers: pane.model.hasLayers,
    hasPull: props.extras.pull !== null,
    draftCount: pane.shown.drafts.length,
    unreadCount: getBadgeCount({
      counts: block.threadCounts,
      remarks: pane.shown.remarks,
      isTheirs: props.extras.pull?.theirs === true,
    }),
    nextUnreviewed: getNextUnreviewed(block.order, state.selected, pane.model.marks.isReviewed),
    isBarHidden: bar.isHidden || (pane.selection?.composerAt ?? null) !== null,
    listener,
    model: pane.model,
    onPickLayer: (key) => {
      setState({
        ...state,
        dialog: null,
        cursor: key,
        layerOpen: { ...state.layerOpen, [key]: true },
      })
    },
    handlePress: (key) => {
      // Marking a file reviewed ticks under the finger, as a switch does.
      if (key === 'm') {
        tapHaptic()
      }

      pane.press(key)
    },
    onOpen: pane.handleOpen,
    onBack: handleBack,
    onMore: () => {
      setState({ ...state, dialog: 'more' })
    },
  }

  return { phone, view, swipe, backRef, handleBarScroll: bar.handleScroll }
}

export { usePhone }
