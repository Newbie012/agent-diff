import { X } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'

import { useKeyboardInset } from '@/hooks/use-keyboard-inset'
import { useLeaving } from '@/hooks/use-leaving'
import { usePickedAboveCard } from '@/hooks/use-picked-above-card'
import { toRange } from '@/lib/threads'

import { CommentForm } from './comment-form'
import type { FileSelection } from './diff-row'
import { getNewCommentForm } from './new-comment-shared'
import type { Picked } from './new-comment-shared'

/** How long the card takes to leave (`phone-composer`). */
const LEAVE_MS = 220

const getLinesSaid = (picked: Picked) => {
  if (picked === undefined || picked === null) {
    return null
  }

  const lines = toRange(picked)

  return lines.start === lines.end
    ? `Line ${String(lines.start)}`
    : `Lines ${String(lines.start)}–${String(lines.end)}`
}

/** The card's head: which lines, in which file, and a round button that closes it. */
const PhoneHead = ({
  picked,
  path,
  onCancel: handleCancel,
}: {
  picked: Picked
  path: string | undefined
  onCancel: () => void
}) => (
  <div className='flex items-center gap-2 text-sm text-muted-foreground'>
    {getLinesSaid(picked) === null ? null : (
      <span className='inline-flex h-5.5 items-center rounded-full bg-accent/24 px-2 font-mono text-xs text-claude'>
        {getLinesSaid(picked)}
      </span>
    )}
    <span className='min-w-0 truncate'>{path?.split('/').at(-1)}</span>
    <button
      aria-label='Cancel comment'
      className='ms-auto grid size-11 shrink-0 press place-items-center'
      onClick={handleCancel}
      type='button'
    >
      <span className='grid size-7.5 place-items-center rounded-full bg-foreground/8 text-muted-foreground'>
        <X aria-hidden className='size-3.5' strokeWidth={2.25} />
      </span>
    </button>
  </div>
)

/** The lines the card was open on, kept while it leaves: a closed pick has none. */
const usePickedWhileOpen = (isOpen: boolean, picked: Picked) => {
  const [held, setHeld] = useState(picked)

  if (isOpen && held !== picked) {
    setHeld(picked)
  }

  return isOpen ? picked : held
}

/**
 * A phone's new comment: a card that floats just above the keyboard, the picked lines scrolled
 * into the gap over it, and slides away once closed. While it leaves it still takes taps, so a
 * second tap on Send never lands on the code under it.
 */
const PhoneComment = ({ selection, isOpen }: { selection: FileSelection; isOpen: boolean }) => {
  const { isShown, isLeaving } = useLeaving(isOpen, LEAVE_MS)
  const [card, setCard] = useState<HTMLDivElement | null>(null)
  const picked = usePickedWhileOpen(isOpen, selection.lines)

  useKeyboardInset(isShown)
  usePickedAboveCard(isOpen ? card : null)

  if (!isShown) {
    return null
  }

  const { onCancel: handleCancel, ...form } = getNewCommentForm(selection, picked)

  return createPortal(
    <div
      className='phone-composer grid gap-0.5 py-1.5 ps-4 pe-1.5 glass'
      data-leaving={isLeaving ? '' : undefined}
      ref={setCard}
    >
      <PhoneHead onCancel={handleCancel} path={selection.path} picked={picked} />
      <CommentForm {...form} look='phone' onCancel={handleCancel} />
      {isLeaving ? <div aria-hidden className='absolute inset-0' /> : null}
    </div>,
    document.body,
  )
}

export { PhoneComment }
