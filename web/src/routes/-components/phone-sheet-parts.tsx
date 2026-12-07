import { Check, LocateFixed, Trash2 } from 'lucide-react'

import { DialogGrabber, DialogRoundClose, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

import { CommentForm } from './comment-form'
import type { LineThreadProps } from './line-thread'
import { CARD_WORDS, getCardStand, StandWord } from './thread-head'

const getLines = ({ start, end }: { start: number | null; end: number | null }) => {
  if (start === null || end === null) {
    return ''
  }

  return start === end ? `Line ${String(start)}` : `Lines ${String(start)}–${String(end)}`
}

/** What the review panel's sheet adds to a thread: the way to its line, and Remove. */
interface SheetTools {
  /** Takes the diff to the thread, at its line or near where it was; null for a thread on no file. */
  go: { label: string; onGo: () => void } | null
  onRemove: () => void
}

const ROUND = 'grid size-8 place-items-center rounded-full bg-foreground/10 text-foreground'

/** The file and its lines in one short run, as the panel's rows name them: `tokens.ts:11–13`. */
const getPlace = (root: LineThreadProps['thread']['root']) => {
  const file = root.path?.split('/').at(-1) ?? ''
  const { start, end } = root

  if (start === null || end === null) {
    return file
  }

  return start === end ? `${file}:${String(start)}` : `${file}:${String(start)}–${String(end)}`
}

/** Where the thread stands and where it is; in the panel's sheet a tap there takes the diff to it. */
const SheetWhere = ({ props, go }: { props: LineThreadProps; go: SheetTools['go'] }) => {
  const { root, replies } = props.thread

  const stand = (
    <span className='flex min-w-0 items-center gap-1.5 text-base whitespace-nowrap'>
      <StandWord stand={getCardStand(root, replies)} />
    </span>
  )

  if (go === null) {
    return (
      <div className='grid min-w-0 flex-1 gap-0.5 py-1.5'>
        {stand}
        <span className='truncate font-mono text-sm text-muted-foreground'>{getPlace(root)}</span>
      </div>
    )
  }

  return (
    <button
      aria-label={go.label}
      className='grid min-w-0 flex-1 press gap-0.5 py-1.5 text-start'
      onClick={() => {
        go.onGo()
      }}
      type='button'
    >
      {stand}
      <span className='flex min-w-0 items-center gap-1 font-mono text-sm text-claude'>
        <span className='truncate'>{getPlace(root)}</span>
        <LocateFixed aria-hidden className='size-3.5 shrink-0' />
      </span>
    </button>
  )
}

/**
 * The sheet's head: where the thread stands, its lines and file, Next and Remove when the panel
 * opened it, and a round close.
 */
const SheetHead = ({
  props,
  onNext,
  isNextFilled,
  tools,
}: {
  props: LineThreadProps
  onNext?: (() => void) | undefined
  /** Once there is nothing to settle, Next is the way on. */
  isNextFilled: boolean
  tools?: SheetTools | undefined
}) => {
  const { root, replies } = props.thread
  const stand = getCardStand(root, replies)

  return (
    <div
      className='relative flex shrink-0 items-start gap-1 ps-5 pe-2 pt-4'
      data-slot='dialog-header'
    >
      <DialogGrabber />
      <SheetWhere go={tools?.go ?? null} props={props} />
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
      {tools === undefined ? null : (
        <button
          aria-label='Remove'
          className='grid size-11 shrink-0 press place-items-center'
          onClick={() => {
            tools.onRemove()
          }}
          type='button'
        >
          <span className={ROUND}>
            <Trash2 aria-hidden className='size-4' />
          </span>
        </button>
      )}
      <DialogRoundClose />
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
  tools?: SheetTools | undefined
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
            draftKey={`reply:${root.id}`}
            isFocused
            look='phone'
            onCancel={() => {
              onReply(false)
            }}
            onSubmit={async (body) => {
              onReply(false)

              const isSent = await props.actions.handleReply(root, body)

              if (!isSent) {
                onReply(true)
              }

              return isSent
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

export { SheetFoot, SheetHead }
export type { SheetProps, SheetTools }
