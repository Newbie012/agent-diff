import { Check, X } from 'lucide-react'
import { useRef, useState } from 'react'

import { Dialog, DialogBody, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useKeyboardInset } from '@/hooks/use-keyboard-inset'
import { cn } from '@/lib/utils'

import { CommentForm } from './comment-form'
import type { LineThreadProps } from './line-thread'
import { OfferedAnswers } from './thread-answers'
import { CARD_WORDS, getCardStand, SettledHereLink, StandWord } from './thread-head'
import { Avatar, Doing, ThreadMessage } from './thread-parts'

const getLines = ({ start, end }: { start: number | null; end: number | null }) => {
  if (start === null || end === null) {
    return ''
  }

  return start === end ? `Line ${String(start)}` : `Lines ${String(start)}–${String(end)}`
}

/** The sheet's head: where the thread stands, its lines and file, Next when the panel opened it, and a round close. */
const SheetHead = ({
  props,
  onNext,
  isNextFilled,
}: {
  props: LineThreadProps
  onNext?: (() => void) | undefined
  /** Once there is nothing to settle, Next is the way on. */
  isNextFilled: boolean
}) => {
  const { root, replies } = props.thread
  const stand = getCardStand(root, replies)

  return (
    <div
      className='relative flex shrink-0 items-start gap-2 ps-5 pe-2 pt-4'
      data-slot='dialog-header'
    >
      <span
        aria-hidden
        className='absolute inset-s-1/2 top-2 h-1.25 w-9 -translate-x-1/2 rounded-full bg-foreground/28'
      />
      <div className='grid min-w-0 flex-1 gap-0.5 py-1.5'>
        <span className='flex items-center gap-1.5 text-base'>
          <StandWord stand={stand} />
          <span className='font-mono text-sm text-muted-foreground'>{getLines(root)}</span>
        </span>
        <span className='truncate font-mono text-sm text-muted-foreground'>
          {root.path?.split('/').at(-1) ?? ''}
        </span>
      </div>
      <DialogTitle>{`${CARD_WORDS[stand]}, ${getLines(root)}`}</DialogTitle>
      {onNext === undefined ? null : (
        <button
          className={cn(
            'my-1.5 h-8 shrink-0 press rounded-full px-3.5 text-sm font-medium',
            isNextFilled ? 'bg-accent text-accent-foreground' : 'bg-foreground/10 text-foreground',
          )}
          onClick={onNext}
          type='button'
        >
          Next ›
        </button>
      )}
      <DialogClose
        render={
          <button
            aria-label='Close'
            className='grid size-11 press place-items-center'
            type='button'
          />
        }
      >
        <span className='grid size-8 place-items-center rounded-full bg-foreground/10 text-foreground'>
          <X aria-hidden className='size-4' strokeWidth={2.25} />
        </span>
      </DialogClose>
    </div>
  )
}

interface SheetProps {
  props: LineThreadProps
  isOpen: boolean
  isReplying: boolean
  onClose: () => void
  onReply: (isReplying: boolean) => void
  /** The panel's sheet moves on to the next thread: by hand, and after a settle. */
  onNext?: (() => void) | undefined
  /** Whether adiff lets the thread be settled; the diff's card judges by its stand instead. */
  canSettle?: boolean | undefined
}

/** Reply and Settle side by side; while you type, Settle steps aside for the box. */
const SheetFoot = ({
  props,
  isReplying,
  onReply,
  onNext,
  canSettle: isSettleable,
}: Omit<SheetProps, 'isOpen' | 'onClose'>) => {
  const { root, replies } = props.thread
  const stand = getCardStand(root, replies)
  const canSettle = isSettleable ?? (stand === 'answered' || stand === 'asked')

  return (
    <div className='flex shrink-0 items-end gap-1.5 px-2.5 pt-1.5 pb-2.5'>
      {canSettle && !isReplying ? (
        <button
          className='flex h-12 shrink-0 press items-center gap-1.5 rounded-full border border-foreground/12 bg-foreground/6 px-4 text-base font-medium'
          onClick={() => {
            void props.actions.handleResolve(root, true)
            onNext?.()
          }}
          type='button'
        >
          <Check aria-hidden className='size-4' strokeWidth={2.5} />
          Settle
        </button>
      ) : null}
      <div className='min-w-0 flex-1 rounded-3xl border border-foreground/9 bg-background ps-4 pe-1'>
        {isReplying ? (
          <CommentForm
            deck={props.deck}
            draftKey={`reply:${root.id}`}
            isFocused
            look='phone'
            onCancel={() => {
              onReply(false)
            }}
            onSubmit={async (body) => {
              await props.actions.handleReply(root, body)
              onReply(false)
            }}
            placeholder='Reply'
            submitLabel='Reply'
          />
        ) : (
          <button
            className='flex h-11 w-full items-center text-start text-base text-subtle'
            onClick={() => {
              onReply(true)
            }}
            type='button'
          >
            Reply…
          </button>
        )}
      </div>
    </div>
  )
}

/** The whole thread on a phone: a sheet over the code, which rides the keyboard while you reply. */
const ThreadSheet = ({
  props,
  isOpen,
  isReplying,
  onClose,
  onReply,
  onNext,
  canSettle,
}: SheetProps) => {
  const { root, replies } = props.thread
  const all = [root, ...replies]
  const stand = getCardStand(root, replies)

  useKeyboardInset(isOpen)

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
        <SheetHead isNextFilled={canSettle === false} onNext={onNext} props={props} />
        <DialogBody>
          <div className='grid gap-4 px-5 pt-1 pb-3'>
            {all.map((comment) => (
              <ThreadMessage
                comment={comment}
                deck={props.deck}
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
