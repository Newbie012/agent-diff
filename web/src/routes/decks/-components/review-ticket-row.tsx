import { Check, ChevronRight } from 'lucide-react'

import { cn } from '@/lib/utils'
import type { ReviewTicket } from '@/lib/view-types'

import { SizeSaid } from './review-layer-card'
import { OpenMark } from './stand-mark'

/** A ticket's size as adiff rolls it up: every file its parts name, once, and their lines. */
const getTicketSize = (ticket: ReviewTicket) => ({
  count: ticket.files.length,
  added: ticket.added,
  removed: ticket.removed,
})

interface TicketRowProps {
  rowKey: string
  ticket: ReviewTicket
  isOpen: boolean
  isCursor: boolean
  onPick: () => void
  register: (key: string) => (node: HTMLElement | null) => void
}

/**
 * A ticket's own row: its number and title, its size, and how many of its parts are read. Closed,
 * it shows the loudest open comment its parts hold; open, its parts below show their own, so it
 * says nothing about them. The ticket never pins: the part being read does.
 */
const TicketRow = ({ rowKey, ticket, isOpen, isCursor, onPick, register }: TicketRowProps) => (
  <button
    aria-expanded={isOpen}
    className={cn(
      'flex w-full min-w-0 items-start gap-2 rounded-lg px-2 py-1.5 text-start hover:bg-row-hover',
      // The keyboard's place moves at once; only the pointer's hover eases.
      isCursor && 'bg-secondary transition-none hover:bg-secondary',
    )}
    onClick={onPick}
    ref={register(rowKey)}
    title={ticket.title}
    type='button'
  >
    <span className='grid h-5 w-4.5 shrink-0 place-items-center font-mono text-xs text-subtle tabular-nums'>
      {ticket.isDone ? (
        <Check aria-label='read' className='size-3 text-success' strokeWidth={3} />
      ) : (
        ticket.address
      )}
    </span>
    <span className='grid min-w-0 flex-1 gap-px'>
      <span
        className={cn(
          'text-ui wrap-break-word',
          isOpen || isCursor ? 'text-foreground' : 'text-muted-foreground',
          isCursor && 'font-medium',
          ticket.isDone && !isOpen && !isCursor && 'text-subtle',
        )}
      >
        {ticket.title}
      </span>
      <span className='flex items-center gap-1.5'>
        <span className='flex-1'>
          <SizeSaid size={getTicketSize(ticket)} />
        </span>
        {isOpen ? null : <OpenMark threads={ticket} />}
        <span className='font-mono text-xs text-subtle tabular-nums'>
          {`${String(ticket.sublayersDone)}/${String(ticket.sublayers)}`}
          <span className='font-sans'> parts</span>
        </span>
        <ChevronRight aria-hidden className='size-3 turn text-subtle' />
      </span>
    </span>
  </button>
)

export { getTicketSize, TicketRow }
