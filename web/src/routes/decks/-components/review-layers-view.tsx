import { Check, ChevronRight } from 'lucide-react'

import { useKeepInView } from '@/hooks/use-keep-in-view'
import { nameLayers } from '@/lib/layer-names'
import { fileKey, getEntryGroups, getLayerAt, getTicketAt, READ_LAYERS } from '@/lib/review-tree'
import type { LayerGroup, RailEntry, TicketGroup } from '@/lib/review-tree'
import { cn } from '@/lib/utils'
import type { RenderedReview, RenderedReviewFile, ReviewTicket } from '@/lib/view-types'

import { RailLead, TicketLead } from './layer-intro'
import { getLayerSize, LayerFiles, LayerRow } from './review-layer-card'
import { NextLayer, OrderNotice, QuestionFirst } from './review-layer-notices'
import { isEntryOpen, isLayerOpen } from './review-state'
import type { ReviewState } from './review-state'
import { getTicketSize, TicketRow } from './review-ticket-row'

interface LayersViewProps {
  block: RenderedReview
  groups: LayerGroup[]
  /** The numbered entries: plain layers, and tickets holding their parts. */
  entries: RailEntry[]
  done: RailEntry[]
  files: ReadonlyMap<string, RenderedReviewFile>
  state: ReviewState
  isReadIn: (layer: number, path: string) => boolean
  onPickLayer: (key: string) => void
  onPickFile: (key: string, path: string) => void
  onReorder: () => void
  /** A new order was asked for and has not arrived yet. */
  isReorderAsked: boolean
  onAllLayers: () => void
}

type Register = ReturnType<typeof useKeepInView>['register']

const PERCENT = 100

/** Where the reader is: a layer, by its index, or a ticket's own row, and the ticket around it. */
interface Here {
  index: number | null
  ticket: number | null
}

/** The layer the reader is in: the cursor's, else the one that holds the open file. */
const getHere = ({
  state,
  groups,
  block,
}: Pick<LayersViewProps, 'state' | 'groups' | 'block'>): Here => {
  const ticket = getTicketAt(state.cursor)

  if (ticket !== null) {
    return { index: null, ticket }
  }

  const index =
    getLayerAt(state.cursor) ??
    groups.find((group) => group.all.includes(state.selected))?.index ??
    0

  return { index, ticket: block.layers[index]?.ticket ?? null }
}

/** Whether a layer is where the reader is: the layer itself, or any part of the ticket on screen. */
const isHereIn = (here: Here, group: LayerGroup) =>
  here.index === null ? group.ticket === here.ticket : group.index === here.index

const getTicket = (block: RenderedReview, number: number) =>
  block.tickets.find((ticket) => ticket.number === number)

/**
 * Where the reader is, in words: "Layer 2 of 4 · part 2 of 3". The layer of lines no layer claims
 * is named, since it is not one of the numbered layers.
 */
const getHereSaid = (block: RenderedReview, here: Here) => {
  const layer = here.index === null ? undefined : block.layers[here.index]
  const ticket = here.ticket === null ? undefined : getTicket(block, here.ticket)
  const of = `of ${String(block.topLevel)}`

  if (layer?.isRemainder === true) {
    return 'Not in any layer'
  }

  if (ticket === undefined) {
    return `Layer ${layer?.address ?? '1'} ${of}`
  }

  return layer === undefined || layer.sublayer === null
    ? `Layer ${ticket.address} ${of}`
    : `Layer ${ticket.address} ${of} · part ${String(layer.sublayer)} of ${String(ticket.sublayers)}`
}

type Sized = ReturnType<typeof getLayerSize>

const setSize = (node: HTMLElement | null, size: Pick<Sized, 'count' | 'read'>) => {
  node?.style.setProperty('--size', String(Math.max(size.count, 1)))

  node?.style.setProperty(
    '--fill',
    `${String(size.count === 0 ? 0 : (size.read * PERCENT) / size.count)}%`,
  )
}

/** One layer's segment, sized by its files and green as far as they are read. */
const Segment = ({ group, size, here }: { group: LayerGroup; size: Sized; here: Here }) => (
  <span
    className='layer-seg'
    data-here={isHereIn(here, group) ? '' : undefined}
    ref={(node) => {
      setSize(node, size)
    }}
  />
)

/** A segment per layer; a ticket's parts sit 1px apart, as one group as wide as their files. */
const Segments = ({
  entries,
  here,
  sizeOf,
}: {
  entries: readonly RailEntry[]
  here: Here
  sizeOf: (group: LayerGroup) => Sized
}) => (
  <div aria-hidden className='flex gap-0.5'>
    {entries.map((entry) =>
      entry.kind === 'layer' ? (
        <Segment group={entry} here={here} key={entry.key} size={sizeOf(entry)} />
      ) : (
        <span
          className='layer-tk'
          key={entry.key}
          ref={(node) => {
            const count = entry.groups.reduce((sum, group) => sum + sizeOf(group).count, 0)

            node?.style.setProperty('--size', String(Math.max(count, 1)))
          }}
        >
          {entry.groups.map((group) => (
            <Segment group={group} here={here} key={group.key} size={sizeOf(group)} />
          ))}
        </span>
      ),
    )}
  </div>
)

/** The whole branch at a glance: a segment per layer, sized by its files, green as it is read. A
 * ticket's parts sit closer together, as one group. */
const LayersMap = (props: LayersViewProps & { here: Here }) => {
  const sizeOf = (group: LayerGroup) =>
    getLayerSize(group, props.block.layers[group.index], props.isReadIn)

  const sizes = props.groups.map((group) => sizeOf(group))

  return (
    <>
      {/* The map and where you are stay pinned; the agent's summary scrolls away under them. */}
      <div
        className='sticky -top-2 z-3 -mx-2 -mt-2 grid h-14 content-center gap-2 border-b border-border bg-wash px-4'
        data-pinned
      >
        <Segments entries={props.entries} here={props.here} sizeOf={sizeOf} />
        <div className='flex items-center justify-between text-xs text-subtle tabular-nums'>
          <span>{getHereSaid(props.block, props.here)}</span>
          <span className='max-md:hidden'>
            {`${String(sizes.reduce((sum, one) => sum + one.read, 0))} of ${String(sizes.reduce((sum, one) => sum + one.count, 0))} files`}
          </span>
          {/* A phone cannot see the whole rail: every layer is a sheet away. */}
          <button
            className='-my-3 inline-flex min-h-11 press items-center gap-0.5 text-sm font-medium text-claude md:hidden'
            onClick={props.onAllLayers}
            type='button'
          >
            All layers
            <ChevronRight aria-hidden className='size-4' />
          </button>
        </div>
      </div>
      {props.block.summary === '' ? null : (
        <p
          className='mx-2 mt-2.5 mb-2 line-clamp-2 text-xs text-muted-foreground'
          title={props.block.summary}
        >
          {props.block.summary}
        </p>
      )}
    </>
  )
}

/** Whether the cursor is on an entry: its own row, or anywhere in the layers it holds. */
const holdsCursor = (entry: RailEntry, cursor: string) =>
  entry.key === cursor || getEntryGroups(entry).some((group) => group.index === getLayerAt(cursor))

/** The read layers show when the reader opened them, or when the cursor is in one of them. */
const isReadFoldOpen = (props: Pick<LayersViewProps, 'state' | 'done'>) =>
  isLayerOpen(props.state, READ_LAYERS) ||
  props.done.some((entry) => holdsCursor(entry, props.state.cursor))

/** Where the open layer's row pins: under the 56px map strip (sticky offsets count from inside
 * the rail's padding). */
const STRIP_PX = 56

/** Marks the open layer's row while it is pinned, so it turns from a card into a full-width band. */
const markStuck = (nav: HTMLElement) => {
  const row = nav.querySelector<HTMLElement>('[data-open-row]')

  if (row !== null) {
    const top = row.getBoundingClientRect().top - nav.getBoundingClientRect().top

    row.toggleAttribute('data-stuck', top <= STRIP_PX + 1)
  }
}

const ReadFold = ({ props, register }: { props: LayersViewProps; register: Register }) => {
  const isOpen = isReadFoldOpen(props)

  const count = props.done
    .flatMap((entry) => getEntryGroups(entry))
    .reduce((sum, group) => sum + group.all.length, 0)

  const isCursor = props.state.cursor === READ_LAYERS

  const numbers = props.done.map((entry) =>
    entry.kind === 'ticket' ? entry.number : Number(entry.address),
  )

  return (
    <button
      aria-expanded={isOpen}
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-ui text-subtle hover:bg-row-hover ${isCursor ? 'tree-cursor bg-secondary' : ''}`}
      onClick={() => {
        props.onPickLayer(READ_LAYERS)
      }}
      ref={register(READ_LAYERS)}
      type='button'
    >
      <span className='grid w-4.5 shrink-0 place-items-center'>
        <Check aria-hidden className='size-3 text-success' strokeWidth={3} />
      </span>
      <span className='flex-1'>
        {`${props.done.length === 1 ? 'Layer' : 'Layers'} ${nameLayers(numbers)} read`}
      </span>
      <span className='text-xs tabular-nums'>{`${String(count)} files`}</span>
      <ChevronRight aria-hidden className='size-3 turn' />
    </button>
  )
}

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

const isUpNext = (upNext: UpNext | null, key: string): upNext is UpNext =>
  upNext !== null && upNext.key === key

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

/**
 * The reading order: a map of the branch, then each layer with its size and what is left to read.
 * Read layers fold into one row; on a layer's last file the next layer is offered in place of
 * its row. A ticket holds its parts, each read as a layer.
 */
const ReviewLayers = (props: LayersViewProps) => {
  const { containerRef, register } = useKeepInView(props.state.cursor)
  const here = getHere(props)
  const doneKeys = new Set(props.done.map((entry) => entry.key))
  const rest = props.entries.filter((entry) => !doneKeys.has(entry.key))
  const isReadOpen = isReadFoldOpen(props)
  const shown = isReadOpen ? [...props.done, ...rest] : rest
  const upNext = getUpNext(shown, props.state.cursor)

  const card = (entry: RailEntry) => (
    <EntryCard entry={entry} key={entry.key} props={props} register={register} upNext={upNext} />
  )

  return (
    <nav
      aria-label='Layers'
      className='min-h-0 overflow-auto p-2'
      data-review-rail
      onScroll={(event) => {
        markStuck(event.currentTarget)
      }}
      ref={containerRef}
    >
      <LayersMap {...props} here={here} />
      <OrderNotice block={props.block} isAsked={props.isReorderAsked} onReorder={props.onReorder} />
      <QuestionFirst
        block={props.block}
        groups={props.groups}
        isHere={(position) => {
          const group = props.groups[position - 1]

          return group !== undefined && isHereIn(here, group)
        }}
        onPickFile={props.onPickFile}
      />
      {props.done.length > 0 ? <ReadFold props={props} register={register} /> : null}
      {props.done.length > 0 ? (
        <div className='fold' data-open={isReadOpen ? '' : undefined} inert={!isReadOpen}>
          <div>{props.done.map((entry) => card(entry))}</div>
        </div>
      ) : null}
      {rest.map((entry) => card(entry))}
    </nav>
  )
}

export { ReviewLayers }
