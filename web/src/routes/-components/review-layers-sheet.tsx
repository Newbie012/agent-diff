import { Check } from 'lucide-react'

import type { CommentMark } from '@/lib/mark-types'
import { getEntryGroups } from '@/lib/review-rail'
import type { LayerGroup } from '@/lib/review-rail'
import { getLayerAt, getTicketAt, ticketKey } from '@/lib/review-tree'
import { getMarkSaid, NO_MARK } from '@/lib/thread-stand'
import { cn } from '@/lib/utils'

import { getLayerSize, SizeSaid } from './review-layer-card'
import type { PhoneProps } from './review-phone'
import { getTicketSize } from './review-ticket-row'
import { StandMark } from './stand-mark'

interface SheetRow {
  key: string
  number: string
  title: string
  size: { count: number; added: number; removed: number }
  threads: CommentMark
  count: string
  isRead: boolean
  isHere: boolean
  /** A ticket's part, set in under its ticket. */
  isPart: boolean
}

const Row = ({ row, onPick }: { row: SheetRow; onPick: (key: string) => void }) => (
  <li>
    <button
      className={cn(
        'flex min-h-14 w-full items-center gap-2.5 py-1.5 pe-3.5 text-start transition-colors duration-150 active:bg-foreground/8',
        row.isPart ? 'ps-10' : 'ps-3.5',
      )}
      onClick={() => {
        onPick(row.key)
      }}
      type='button'
    >
      <span
        className={cn(
          'grid h-6 shrink-0 place-items-center rounded-full font-mono',
          row.isPart ? 'w-7.5 text-xs' : 'w-6 text-sm',
          row.isHere ? 'bg-accent text-accent-foreground' : 'text-subtle',
        )}
      >
        {row.isRead && !row.isHere ? (
          <Check aria-label='read' className='size-3.5 text-success' strokeWidth={3} />
        ) : (
          row.number
        )}
      </span>
      <span className='grid min-w-0 flex-1 gap-0.5'>
        <span className='text-base/5 wrap-anywhere'>{row.title}</span>
        <SizeSaid size={row.size} />
      </span>
      {row.threads.open > 0 ? (
        <StandMark said={getMarkSaid(row.threads)} stand={row.threads.stand} />
      ) : null}
      <span className='shrink-0 font-mono text-sm text-subtle tabular-nums'>{row.count}</span>
    </button>
  </li>
)

/**
 * Every layer on one sheet, for a phone that cannot see the whole rail: tap one to open it. A
 * ticket lists its parts under it; the ticket's own row counts its parts read and, always open
 * here, leaves the comment marks to its parts.
 */
const LayersSheet = ({ props }: { props: PhoneProps }) => {
  const { model, block } = props
  const cursorTicket = getTicketAt(props.state.cursor)

  const here =
    getLayerAt(props.state.cursor) ??
    model.groups.find((group) => group.all.includes(props.state.selected))?.index

  const toRow = (group: LayerGroup): SheetRow => {
    const size = getLayerSize(group, block.layers[group.index], model.marks.isReadIn)
    const layer = block.layers[group.index]

    return {
      key: group.key,
      number: layer?.isRemainder === true ? '·' : group.address,
      title: group.title,
      size,
      threads: layer ?? NO_MARK,
      count: size.count === 0 ? '—' : `${String(size.read)}/${String(size.count)}`,
      isRead: size.isDone,
      isHere: cursorTicket === null && group.index === here,
      isPart: group.ticket !== null,
    }
  }

  const rows: SheetRow[] = []

  model.entries.forEach((entry) => {
    const ticket =
      entry.kind === 'ticket' ? block.tickets.find((one) => one.number === entry.number) : undefined

    if (ticket !== undefined) {
      rows.push({
        key: ticketKey(ticket.number),
        number: ticket.address,
        title: ticket.title,
        size: getTicketSize(ticket),
        threads: NO_MARK,
        count: `${String(ticket.sublayersDone)}/${String(ticket.sublayers)}`,
        isRead: ticket.isDone,
        isHere: cursorTicket === ticket.number,
        isPart: false,
      })
    }

    getEntryGroups(entry).forEach((group) => {
      rows.push(toRow(group))
    })
  })

  return (
    <ul className='m-0 mx-2 mb-10 list-none more-group p-0'>
      {rows.map((row) => (
        <Row key={row.key} onPick={props.onPickLayer} row={row} />
      ))}
    </ul>
  )
}

export { LayersSheet }
