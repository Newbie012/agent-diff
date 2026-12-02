import { useRef, useState } from 'react'

import { Dialog, DialogBody, DialogContent } from '@/components/ui/dialog'
import { useNewestInView } from '@/hooks/use-newest-in-view'
import { cn } from '@/lib/utils'

import type { LineThreadProps } from './line-thread'
import { SheetFoot, SheetHead } from './phone-sheet-parts'
import type { SheetProps } from './phone-sheet-parts'
import { OfferedAnswers } from './thread-answers'
import { getCardStand, SettledHereLink, StandWord } from './thread-head'
import { Avatar, Doing, ThreadMessage } from './thread-parts'

/** The whole thread on a phone: a sheet over the code, which rides the keyboard while you reply. */
const ThreadSheet = ({
  props,
  isOpen,
  isReplying,
  onClose,
  onReply,
  onNext,
  canSettle,
  tools,
}: SheetProps) => {
  const { root, replies } = props.thread
  const all = [root, ...replies]
  const stand = getCardStand(root, replies)

  // The sheet opens at the newest message, and comes back to it when one is added, yours too.
  const toNewest = useNewestInView(`${root.id}:${String(all.length)}`)

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
      open={isOpen}
    >
      <DialogContent variant='sheet'>
        <SheetHead isNextFilled={canSettle === false} onNext={onNext} props={props} tools={tools} />
        <DialogBody>
          <div className='grid gap-4 px-5 pt-1 pb-3' ref={toNewest}>
            {all.map((comment) => (
              <ThreadMessage
                comment={comment}
                isLarge
                isLatest={comment === all.at(-1)}
                key={comment.id}
                live={props.live}
              />
            ))}
            {stand === 'waiting' ? <Doing doing={root.doing} /> : null}
            <OfferedAnswers isLarge props={props} />
          </div>
        </DialogBody>
        <SheetFoot
          canSettle={canSettle}
          isReplying={isReplying}
          onNext={onNext}
          onReply={onReply}
          props={props}
        />
      </DialogContent>
    </Dialog>
  )
}

/**
 * A thread on a phone: one target under its lines, with the newest message cut to three lines.
 * A tap opens the thread as a sheet; "Reply…" opens it ready to type.
 */
const PhoneThread = (props: LineThreadProps) => {
  const [isOpen, setIsOpen] = useState(false)
  const [isReplying, setIsReplying] = useState(false)
  const keyboardHold = useRef<HTMLInputElement | null>(null)
  const { root, replies } = props.thread
  const stand = getCardStand(root, replies)
  const newest = replies.at(-1) ?? root
  const count = replies.length + 1

  const open = (isToReply: boolean) => {
    /* Safari raises the keyboard only for a focus inside the tap itself, so a field in the card
       takes it now and the sheet's box takes it over when it opens. */
    if (isToReply) {
      keyboardHold.current?.focus()
    }

    setIsReplying(isToReply)
    setIsOpen(true)
  }

  return (
    <div
      className={cn(
        'sticky inset-s-3 my-2 thread-width overflow-hidden rounded-2xl border bg-wash font-sans whitespace-normal',
        stand === 'asked' ? 'border-stand-asked/45' : 'border-border',
      )}
    >
      <button
        className='grid w-full gap-1 px-3.5 pt-2.5 text-start'
        onClick={() => {
          open(false)
        }}
        type='button'
      >
        <span className='flex h-6 items-center gap-1.5 text-sm'>
          <StandWord stand={stand} />
          <span className='flex-1' />
          <span className='text-subtle tabular-nums'>
            {`${String(count)} ${count === 1 ? 'message' : 'messages'}`}
          </span>
        </span>
        <span className='flex items-center gap-1.5 text-sm text-muted-foreground'>
          <Avatar isMine={newest.author === 'you'} />
          {newest.author === 'you' ? 'You' : 'Agent'}
        </span>
        <span className='line-clamp-3 ps-5.5 text-base/6 wrap-anywhere text-foreground'>
          {newest.body}
        </span>
      </button>
      {props.settledHere === null || props.settledHere === undefined ? null : (
        <div className='flex px-3.5 pt-2 text-sm'>
          <SettledHereLink here={props.settledHere} />
        </div>
      )}
      <div className='p-2.5'>
        <button
          className='flex h-11 w-full press items-center rounded-full border border-border bg-background px-4 text-base text-subtle'
          onClick={() => {
            open(true)
          }}
          type='button'
        >
          Reply…
        </button>
      </div>
      <input aria-hidden className='sr-only' ref={keyboardHold} tabIndex={-1} />
      <ThreadSheet
        isOpen={isOpen}
        isReplying={isReplying}
        onClose={() => {
          setIsOpen(false)
          setIsReplying(false)
        }}
        onReply={setIsReplying}
        props={props}
      />
    </div>
  )
}

export { PhoneThread, ThreadSheet }
