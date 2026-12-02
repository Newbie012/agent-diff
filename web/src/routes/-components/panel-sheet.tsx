import { isPhone } from '@/hooks/use-is-phone'
import { isReadInPanel } from '@/lib/review-panel'

import { getGoLabel } from './panel-entry-actions'
import { ThreadSheet } from './phone-thread'
import type { ReviewState } from './review-state'
import { getPlaced } from './use-panel'
import type { ReviewPanelProps, usePanel } from './use-panel'

type Panel = ReturnType<typeof usePanel>

/** A phone shows one screen at a time, so taking the diff to a thread leaves the panel for it. */
const getShownOnPhone = (): Partial<ReviewState> =>
  isPhone() ? { isPanelOpen: false, focus: 'diff' } : {}

/**
 * On a phone a tap opens the thread as a sheet over the list. Settle sits beside Reply while the
 * thread stands answered or asked; a reply keeps the sheet on the thread, and Next moves on. Its
 * line and file take the diff there, and Remove removes it, as the row's icons do on a wide screen.
 */
const PanelSheet = ({ props, panel }: { props: ReviewPanelProps; panel: Panel }) => {
  const { state, flat, actions } = panel
  const entries = flat.filter((entry) => entry.kind === 'thread')
  const threads = entries.map((entry) => entry.thread)
  const entry = entries.find((one) => one.thread.id === state.sheet?.id)

  if (entry === undefined) {
    return null
  }

  const { thread } = entry

  const go = () => {
    state.setSheet(null)

    if (isReadInPanel(entry)) {
      props.onShowLayer(thread)
    } else {
      props.onJump(thread)
    }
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
        thread: getPlaced(thread, props),
        live: props.comments.live,
        actions,
      }}
      tools={{
        go: thread.file === '' ? null : { label: getGoLabel(entry), onGo: go },
        onRemove: () => {
          state.setSheet(null)
          void props.acts.remove(thread)
        },
      }}
    />
  )
}

export { getShownOnPhone, PanelSheet }
