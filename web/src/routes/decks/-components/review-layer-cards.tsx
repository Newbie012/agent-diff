import { getEntryGroups } from '@/lib/review-rail'
import type { LayerGroup, RailEntry, TicketGroup } from '@/lib/review-rail'
import { fileKey } from '@/lib/review-tree'
import { cn } from '@/lib/utils'
import type { ReviewTicket } from '@/lib/view-types'

import { RailLead, TicketLead } from './layer-intro'
import { getLayerSize, LayerFiles, LayerRow } from './review-layer-card'
import { NextLayer } from './review-layer-notices'
import { getTicket } from './review-layers-map'
import type { LayersViewProps, Register } from './review-layers-props'
import { isEntryOpen, isLayerOpen } from './review-state'
import { getTicketSize, TicketRow } from './review-ticket-row'

const isOnLastFile = (group: LayerGroup, cursor: string) => {
  const last = group.files.at(-1)

  return last !== undefined && cursor === fileKey(group.index, last)
}

/** Files the order names that are no longer in the diff, struck through under their own caption. */
const Vanished = ({ paths }: { paths: readonly string[] }) =>
  paths.length === 0 ? null : (
    <ul className='m-0 list-none ps-8.5 pe-2 pb-1.5'>
      <li className='pt-1 text-xs/5 text-subtle'>gone since the order was written</li>
      {paths.map((path) => (
        <li
          className='truncate font-mono text-xs/5 text-subtle line-through'
          key={path}
          title={path}
        >
          {path.slice(path.lastIndexOf('/') + 1)}
        </li>
      ))}
    </ul>
  )

const LayerBody = ({ group, props, register }: CardProps) => {
  const vanished = props.block.layers[group.index]?.vanished ?? []

  return (
    <>
      <RailLead
        block={props.block}
        index={group.index}
        onPickFile={props.onPickFile}
        selected={props.state.selected}
      />
      {group.all.length === 0 ? (
        <p className='m-0 ps-8.5 pe-2 pb-2 text-xs text-subtle'>
          Nothing left in this diff: its files changed after the order was written.
        </p>
      ) : null}
      {group.files.length > 0 ? (
        <LayerFiles
          block={props.block}
          cursor={props.state.cursor}
          files={props.files}
          group={group}
          isReadIn={props.isReadIn}
          onPickFile={props.onPickFile}
          register={register}
        />
      ) : null}
      <Vanished paths={vanished} />
    </>
  )
}

interface CardProps {
  group: LayerGroup
  props: LayersViewProps
  register: Register
}

const LayerCard = ({ group, props, register }: CardProps) => {
  const layer = props.block.layers[group.index]
  const isOpen = isLayerOpen(props.state, group.key)

  return layer === undefined ? null : (
    // A ticket's part is set in under the ticket's title, its files and lead with it.
    <div className={cn('mb-0.5', group.ticket !== null && 'ps-6.5')}>
      <LayerRow
        group={group}
        isCursor={props.state.cursor === group.key}
        isOpen={isOpen}
        layer={layer}
        onPick={() => {
          props.onPickLayer(group.key)
        }}
        register={register}
        size={getLayerSize(group, props.block.layers[group.index], props.isReadIn)}
      />
      <div className='fold' data-open={isOpen ? '' : undefined} inert={!isOpen}>
        <div>
          <LayerBody group={group} props={props} register={register} />
        </div>
      </div>
    </div>
  )
}

/** The row `]` reaches next from a layer's last file, and how its card says so. */
interface UpNext {
  key: string
  said: string
  isPart: boolean
}

/**
 * On a layer's last file, the row after it turns into a card. Inside a ticket the next part takes
 * it; after a ticket's last part, or a plain layer, the next entry does.
 */
const getUpNext = (shown: readonly RailEntry[], cursor: string): UpNext | null => {
  const groups = shown.flatMap((entry) => getEntryGroups(entry))
  const ending = groups.find((group) => isOnLastFile(group, cursor))

  if (ending === undefined) {
    return null
  }

  const after = groups[groups.indexOf(ending) + 1]

  if (after !== undefined && ending.ticket !== null && after.ticket === ending.ticket) {
    return { key: after.key, said: `End of part ${ending.address} · up next`, isPart: true }
  }

  const at = shown.findIndex((entry) => getEntryGroups(entry).includes(ending))
  const next = shown[at + 1]

  return next === undefined
    ? null
    : {
        key: next.key,
        said:
          ending.ticket === null
            ? 'End of this layer · up next'
            : `End of layer ${String(ending.ticket)} · up next`,
        isPart: false,
      }
}

interface EntryProps {
  props: LayersViewProps
  register: Register
  upNext: UpNext | null
}

const isUpNext = (upNext: UpNext | null, key: string): upNext is UpNext => upNext?.key === key

/** A layer's card, or in its place the card that offers it next. */
const GroupCard = ({ group, ...rest }: EntryProps & { group: LayerGroup }) =>
  isUpNext(rest.upNext, group.key) ? (
    <NextLayer
      isPart={rest.upNext.isPart}
      name={`${group.address} · ${group.title}`}
      onPick={() => {
        rest.props.onPickLayer(group.key)
      }}
      said={rest.upNext.said}
      size={getLayerSize(group, rest.props.block.layers[group.index], rest.props.isReadIn)}
    />
  ) : (
    <LayerCard group={group} props={rest.props} register={rest.register} />
  )

/** A ticket: its row, then, open, its lead while no part is open, and its parts. */
const TicketCard = ({
  entry,
  ticket,
  ...rest
}: EntryProps & { entry: TicketGroup; ticket: ReviewTicket }) => {
  const { props } = rest
  const isOpen = isEntryOpen(props.state, entry)
  const isPartOpen = entry.groups.some((group) => isLayerOpen(props.state, group.key))

  return (
    <div className='mb-0.5'>
      <TicketRow
        isCursor={props.state.cursor === entry.key}
        isOpen={isOpen}
        onPick={() => {
          props.onPickLayer(entry.key)
        }}
        register={rest.register}
        rowKey={entry.key}
        ticket={ticket}
      />
      <div className='fold' data-open={isOpen ? '' : undefined} inert={!isOpen}>
        <div>
          {isPartOpen ? null : (
            <TicketLead
              block={props.block}
              onPickFile={props.onPickFile}
              selected={props.state.selected}
              ticket={ticket}
            />
          )}
          {entry.groups.map((group) => (
            <GroupCard group={group} key={group.key} {...rest} />
          ))}
        </div>
      </div>
    </div>
  )
}

/** A numbered entry: a plain layer, or a ticket; either may be offered as up next instead. */
const EntryCard = ({ entry, ...rest }: EntryProps & { entry: RailEntry }) => {
  if (entry.kind === 'layer') {
    return <GroupCard group={entry} {...rest} />
  }

  const ticket = getTicket(rest.props.block, entry.number)

  if (ticket === undefined) {
    return null
  }

  return isUpNext(rest.upNext, entry.key) ? (
    <NextLayer
      name={`${ticket.address} · ${ticket.title}`}
      onPick={() => {
        rest.props.onPickLayer(entry.key)
      }}
      said={rest.upNext.said}
      size={getTicketSize(ticket)}
    />
  ) : (
    <TicketCard entry={entry} ticket={ticket} {...rest} />
  )
}

export { EntryCard, getUpNext }
