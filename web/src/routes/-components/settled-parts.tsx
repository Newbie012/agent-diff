import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { DialogBody, DialogGrabber, DialogRoundClose, DialogTitle } from '@/components/ui/dialog'
import { PopoverTitle } from '@/components/ui/popover'
import type { LiveState } from '@/lib/review-schema'
import { getCommentKey } from '@/lib/threads'
import type { PlacedThread } from '@/lib/threads'
import { cn } from '@/lib/utils'

import { ThreadBody } from './line-thread'
import type { ThreadActions } from './line-thread'
import { SettledCheck } from './thread-head'

const getMessages = (count: number) => `${String(count)} ${count === 1 ? 'message' : 'messages'}`

const countOf = (thread: PlacedThread) => thread.replies.length + 1

/** How the list is framed: a popover over the code, or a phone's sheet with a grabber and a round close. */
interface Frame {
  title: (said: string) => ReactNode
  isSheet: boolean
}

const Head = ({ children, count, frame }: { children: ReactNode; count: number; frame: Frame }) => (
  <div
    className={cn(
      'flex shrink-0 items-center gap-1.5',
      frame.isSheet ? 'relative h-16 ps-5 pe-2 pt-2' : 'h-9 border-b border-border px-3',
    )}
    data-slot={frame.isSheet ? 'dialog-header' : undefined}
  >
    {frame.isSheet ? <DialogGrabber /> : null}
    {children}
    <span className='flex-1' />
    <span className='shrink-0 text-xs text-subtle tabular-nums max-md:text-sm'>
      {getMessages(count)}
    </span>
    {frame.isSheet ? <DialogRoundClose /> : null}
  </div>
)

/** What scrolls under the head: the sheet's own body, or the popover's whole list. */
const Rows = ({ children, frame }: { children: ReactNode; frame: Frame }) =>
  frame.isSheet ? (
    <DialogBody>
      <div className='px-2 pb-3'>{children}</div>
    </DialogBody>
  ) : (
    children
  )

/** Each settled thread as one row with the start of what you said; a click opens it here. */
const Listed = ({
  threads,
  line,
  onPick,
  frame,
}: {
  threads: PlacedThread[]
  line: number | null
  onPick: (thread: PlacedThread) => void
  frame: Frame
}) => (
  <>
    <Head count={threads.reduce((sum, thread) => sum + countOf(thread), 0)} frame={frame}>
      <SettledCheck />
      {frame.title(`${String(threads.length)} settled on line ${String(line ?? '')}`)}
    </Head>
    <Rows frame={frame}>
      <div className='grid grid-cols-1 p-1'>
        {threads.map((thread) => (
          <button
            className='flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-start hover:bg-row-hover focus-visible:bg-row-hover max-md:h-14 max-md:rounded-2xl max-md:px-4 max-md:text-base'
            key={getCommentKey(thread.root)}
            onClick={() => {
              onPick(thread)
            }}
            type='button'
          >
            <span className='min-w-0 flex-1 truncate'>{thread.root.body.split('\n')[0]}</span>
            <span className='shrink-0 text-xs text-subtle tabular-nums'>{countOf(thread)}</span>
            <ChevronRight aria-hidden className='size-3.5 shrink-0 text-subtle' />
          </button>
        ))}
      </div>
    </Rows>
  </>
)

/** One settled thread, as its card shows it, with Reopen and a reply to send it back. */
const Opened = ({
  thread,
  onBack,
  frame,
  ...shared
}: {
  thread: PlacedThread
  onBack: () => void
  frame: Frame
  live: LiveState
  actions: ThreadActions
}) => (
  <>
    <Head count={countOf(thread)} frame={frame}>
      <button
        aria-label='Back to the settled list'
        className='-ms-1.5 grid size-6 place-items-center rounded-md text-subtle hover:bg-row-hover hover:text-foreground max-md:-ms-3 max-md:size-11'
        onClick={onBack}
        type='button'
      >
        <ChevronLeft aria-hidden className='size-3.5 max-md:size-5' />
      </button>
      <SettledCheck />
      {frame.title('Settled')}
    </Head>
    <Rows frame={frame}>
      <ThreadBody {...shared} thread={thread} />
    </Rows>
  </>
)

const POPOVER: Frame = {
  title: (said) => <PopoverTitle>{said}</PopoverTitle>,
  isSheet: false,
}

const SHEET: Frame = {
  title: (said) => (
    <>
      <span className='truncate text-base font-medium'>{said}</span>
      <DialogTitle>{said}</DialogTitle>
    </>
  ),
  isSheet: true,
}

export { Listed, Opened, POPOVER, SHEET }
export type { Frame }
