import { X } from 'lucide-react'
import { createPortal } from 'react-dom'

import { useIsPhone } from '@/hooks/use-is-phone'
import { useKeyboardInset } from '@/hooks/use-keyboard-inset'
import { toRange } from '@/lib/threads'

import { CommentForm } from './comment-form'
import type { FileSelection } from './diff-row'

const getLinesSaid = (picked: FileSelection['lines']) => {
  if (picked === undefined || picked === null) {
    return null
  }

  const lines = toRange(picked)

  return lines.start === lines.end
    ? `Line ${String(lines.start)}`
    : `Lines ${String(lines.start)}–${String(lines.end)}`
}

/** The phone card's head: which lines, in which file, and a round button that closes it. */
const PhoneHead = ({ selection }: { selection: FileSelection }) => (
  <div className='flex items-center gap-2 text-sm text-muted-foreground'>
    {getLinesSaid(selection.lines) === null ? null : (
      <span className='inline-flex h-5.5 items-center rounded-full bg-accent/24 px-2 font-mono text-xs text-claude'>
        {getLinesSaid(selection.lines)}
      </span>
    )}
    <span className='min-w-0 truncate'>{selection.path?.split('/').at(-1)}</span>
    <button
      aria-label='Cancel comment'
      className='ms-auto grid size-11 shrink-0 press place-items-center'
      onClick={selection.handleCancel}
      type='button'
    >
      <span className='grid size-7.5 place-items-center rounded-full bg-foreground/8 text-muted-foreground'>
        <X aria-hidden className='size-3.5' strokeWidth={2.25} />
      </span>
    </button>
  </div>
)

/**
 * The box for a new comment on the picked lines: under them on a wide screen; on a phone a card
 * that floats just above the keyboard, so the lines stay in view while the reader types. What is
 * typed is kept per file, so a diff redrawn by an agent's edits never empties it.
 */
const NewComment = ({ deck, selection }: { deck: string; selection: FileSelection }) => {
  const isPhone = useIsPhone()

  useKeyboardInset(isPhone)

  const shared = {
    deck,
    draftKey: `new:${deck}:${selection.path ?? ''}`,
    isFocused: true,
    onCancel: selection.handleCancel,
    onSubmit: selection.handlePost,
    placeholder: 'Comment on these lines',
    submitLabel: 'Comment',
  }

  return isPhone ? (
    createPortal(
      <div className='phone-composer grid gap-0.5 py-1.5 ps-4 pe-1.5 glass'>
        <PhoneHead selection={selection} />
        <CommentForm {...shared} look='phone' />
      </div>,
      document.body,
    )
  ) : (
    <div className='py-2'>
      <div className='sticky inset-s-3 thread-width rounded-lg border border-border bg-wash p-3'>
        <CommentForm {...shared} />
      </div>
    </div>
  )
}

export { NewComment }
