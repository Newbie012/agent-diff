import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import type { Comment, LiveState } from '@/lib/live-schema'
import { getCommentKey } from '@/lib/threads'
import type { PlacedThread } from '@/lib/threads'
import { cn } from '@/lib/utils'

import { RoomEnter } from './room'
import { ThreadFoot } from './thread-foot'
import { getCardStand, SettledHereLink, StandWord, ThreadHead } from './thread-head'
import type { SettledHere } from './thread-head'
import { Doing, Middle, splitMessages, ThreadMessage } from './thread-parts'

interface ThreadActions {
  isNew: (comment: Comment) => boolean
  markKnown: (entered: Comment[]) => void
  handleReply: (root: Comment, body: string) => Promise<void>
  handleResolve: (root: Comment, resolved: boolean) => Promise<void>
}

interface LineThreadProps {
  deck: string
  thread: PlacedThread
  live: LiveState
  revision: number
  actions: ThreadActions
  /** The diff cursor is on the thread's lines: its Settle is the one a key would press. */
  isCurrent?: boolean
  settledHere?: SettledHere | null
  /** A control the head carries beside the stand, such as the way to where the thread was. */
  headAction?: ReactNode
}

const QUOTE_LINES = 3

/** A message, entering once when it is new to this reader. */
const Entering = ({
  comment,
  props,
  isLatest,
}: {
  comment: Comment
  props: LineThreadProps
  isLatest: boolean
}) => (
  <RoomEnter
    isNew={props.actions.isNew(comment) && !props.actions.isNew(props.thread.root)}
    onEntered={() => {
      props.actions.markKnown([comment])
    }}
  >
    <ThreadMessage comment={comment} deck={props.deck} isLatest={isLatest} live={props.live} />
  </RoomEnter>
)

/** Your first message and the newest exchange stay whole; the middle folds. */
const Messages = (props: LineThreadProps) => {
  const all = [props.thread.root, ...props.thread.replies]
  const { first, middle, last } = splitMessages(all)
  const newest = all.at(-1)

  const shown = (comment: Comment) => (
    <Entering
      comment={comment}
      isLatest={comment === newest}
      key={getCommentKey(comment)}
      props={props}
    />
  )

  return (
    <>
      {first.map((comment) => shown(comment))}
      <Middle count={middle.length}>{middle.map((comment) => shown(comment))}</Middle>
      {last.map((comment) => shown(comment))}
    </>
  )
}

/** The lines as they were when the code under the thread changed, three at most. */
const Before = ({ code }: { code: string }) => (
  <div className='grid gap-1'>
    <span className='text-xs text-subtle'>Before the change</span>
    <pre className='m-0 overflow-hidden rounded-md bg-background px-2.5 py-1.5 font-mono text-xs text-ellipsis whitespace-pre text-muted-foreground'>
      {code.split('\n').slice(0, QUOTE_LINES).join('\n')}
    </pre>
  </div>
)

const ThreadBody = (props: LineThreadProps) => {
  const { root, replies, isOutdated } = props.thread
  const stand = getCardStand(root, replies)

  return (
    <div className='grid gap-3 px-3 pt-2.5 pb-3'>
      {isOutdated && root.code !== '' ? <Before code={root.code} /> : null}
      <Messages {...props} />
      {stand === 'waiting' ? <Doing doing={root.doing} /> : null}
      {/* Nothing is answered while it waits for the agent, so there is nothing to settle yet. */}
      <ThreadFoot canSettle={stand !== 'waiting' && stand !== 'filed'} props={props} />
    </div>
  )
}

const ThreadShell = ({ isAsked, children }: { isAsked: boolean; children: ReactNode }) => (
  <div
    className={cn(
      'sticky inset-s-3 my-2 grid thread-width grid-cols-1 overflow-hidden rounded-lg border bg-wash font-sans text-sm whitespace-normal',
      isAsked ? 'border-stand-asked/45' : 'border-border',
    )}
  >
    {children}
  </div>
)

/** A settled thread is one quiet row with the start of what you said; it opens in place. */
const SettledThread = (props: LineThreadProps) => {
  const { root, replies } = props.thread
  const count = replies.length + 1

  return (
    <ThreadShell isAsked={false}>
      <Collapsible>
        <div className='flex h-8 items-center px-3'>
          <CollapsibleTrigger size='sm'>
            <StandWord stand='settled' />
            <span className='min-w-0 flex-1 truncate text-muted-foreground'>
              {root.body.split('\n')[0]}
            </span>
            <span className='shrink-0 text-subtle tabular-nums'>
              {`${String(count)} ${count === 1 ? 'message' : 'messages'}`}
            </span>
            <ChevronRight className='size-3 shrink-0 transition-transform group-data-panel-open/trigger:rotate-90' />
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <div className='border-t border-border'>
            <ThreadBody {...props} />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </ThreadShell>
  )
}

const OpenThread = (props: LineThreadProps) => {
  const stand = getCardStand(props.thread.root, props.thread.replies)

  return (
    <ThreadShell isAsked={stand === 'asked'}>
      <ThreadHead isOutdated={props.thread.isOutdated} stand={stand}>
        <SettledHereLink here={props.settledHere} />
        {props.headAction}
      </ThreadHead>
      <ThreadBody {...props} />
    </ThreadShell>
  )
}

export { OpenThread, SettledThread, ThreadBody }
export type { LineThreadProps, ThreadActions }
