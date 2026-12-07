import { Check, RotateCcw } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/lib/utils'

import { CommentForm } from './comment-form'
import type { LineThreadProps } from './line-thread'
import { RoomPanel } from './room'
import { getOfferedChoices, OfferedAnswers } from './thread-answers'

const REPLY_WORDS = { placeholder: 'Reply', submitLabel: 'Reply' } as const

const SettleButton = ({ props }: { props: LineThreadProps }) => {
  const isSettled = props.thread.root.resolved === true

  return (
    <button
      className={cn(
        'inline-flex h-8 shrink-0 press items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium max-md:h-11 max-md:rounded-full max-md:px-4 max-md:text-base',
        props.isCurrent === true && !isSettled
          ? 'border-accent bg-accent text-accent-foreground'
          : 'border-border hover:bg-row-hover',
      )}
      onClick={() => {
        void props.actions.handleResolve(props.thread.root, !isSettled)
      }}
      type='button'
    >
      {isSettled ? <RotateCcw className='size-3.5' /> : <Check className='size-3.5' />}
      {isSettled ? 'Reopen' : 'Settle'}
    </button>
  )
}

const getReplyWord = (canSettle: boolean, hasChoices: boolean) => {
  if (hasChoices) {
    return 'Or write your own…'
  }

  return canSettle ? 'Reply…' : 'Add to this…'
}

/** The answers the agent offered, then reply and the one action the thread's state calls for. */
const ThreadFoot = ({ props, canSettle }: { props: LineThreadProps; canSettle: boolean }) => {
  const [isReplying, setIsReplying] = useState(false)
  const hasChoices = getOfferedChoices(props.thread).length > 0
  const { root } = props.thread

  return (
    <>
      <OfferedAnswers props={props} />
      <div>
        <RoomPanel isOpen={isReplying}>
          <CommentForm
            draftKey={`reply:${root.id}`}
            isFocused
            onCancel={() => {
              setIsReplying(false)
            }}
            onSubmit={async (body) => {
              setIsReplying(false)

              const isSent = await props.actions.handleReply(root, body)

              if (!isSent) {
                setIsReplying(true)
              }

              return isSent
            }}
            {...REPLY_WORDS}
          />
        </RoomPanel>
        <RoomPanel isOpen={!isReplying}>
          <div className='flex gap-1.5'>
            <button
              className='h-8 flex-1 rounded-lg border hover-border border-border bg-background px-2.5 text-start text-sm hover-text text-subtle max-md:h-11 max-md:rounded-full max-md:px-4 max-md:text-base'
              data-reply-open
              onClick={() => {
                setIsReplying(true)
              }}
              type='button'
            >
              {getReplyWord(canSettle, hasChoices)}
            </button>
            {canSettle ? <SettleButton props={props} /> : null}
          </div>
        </RoomPanel>
      </div>
    </>
  )
}

export { ThreadFoot }
