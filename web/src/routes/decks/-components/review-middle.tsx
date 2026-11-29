import { Kbd } from '@/components/ui/kbd'

import { ReviewDiffColumn } from './review-diff-column'
import { FileActions } from './review-file-actions'
import { ThreadsColumn } from './threads-column'
import type { ReviewPaneProps } from './use-review-model'
import type { useReviewPane } from './use-review-pane'
import type { ThreadsLead } from './use-threads-lead'

interface MiddleProps {
  props: ReviewPaneProps
  pane: ReturnType<typeof useReviewPane>
  lead: ThreadsLead
  onPress: (key: string) => void
}

interface LeadSwitchProps {
  isThreads: boolean
  left: number
  onTurn: () => void
}

const LEAD_BUTTON =
  'inline-flex h-6 items-center gap-1.5 rounded-md px-2.5 font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-secondary aria-pressed:text-foreground'

/** The diff or the threads in the middle (`T`); the threads say how many are left. */
const LeadSwitch = ({ isThreads, left, onTurn }: LeadSwitchProps) => (
  <fieldset className='m-0 inline-flex min-w-0 shrink-0 items-center gap-0.5 rounded-lg border border-border bg-background p-0.5'>
    <legend className='sr-only'>What fills the middle</legend>
    <button
      aria-pressed={!isThreads}
      className={LEAD_BUTTON}
      onClick={isThreads ? onTurn : undefined}
      title='The diff in the middle (T)'
      type='button'
    >
      Diff
    </button>
    <button
      aria-pressed={isThreads}
      className={LEAD_BUTTON}
      onClick={isThreads ? undefined : onTurn}
      title='Every thread that needs you, in the middle (T)'
      type='button'
    >
      Threads
      <span className='font-normal text-subtle tabular-nums'>{`${String(left)} left`}</span>
      <span className='key-hint'>
        <Kbd>T</Kbd>
      </span>
    </button>
  </fieldset>
)

/** What fills the middle: the selected file's diff, or every thread that needs you (`T`). */
const ReviewMiddle = ({ props, pane, lead, onPress }: MiddleProps) => {
  const { state } = props
  const handleTurn = lead.turn

  if (lead.isOn) {
    return (
      <ThreadsColumn
        actions={pane.comments.actions}
        deck={props.deck}
        lead={lead}
        live={pane.comments.live}
        onTurn={handleTurn}
        revision={pane.comments.revision}
      />
    )
  }

  return (
    <ReviewDiffColumn
      acts={pane.acts}
      comments={pane.comments}
      file={pane.file}
      headActions={
        <FileActions
          canOpen={props.block.worktree !== null && pane.file?.status !== 'deleted'}
          isLayered={state.isLayered}
          isReviewed={pane.file !== undefined && pane.model.isReadHere(pane.file.path)}
          onPress={onPress}
        />
      }
      jump={pane.jump}
      marks={pane.model.marks}
      props={props}
      selection={pane.selection}
      whole={pane.model.files.get(state.selected)}
    />
  )
}

export { LeadSwitch, ReviewMiddle }
