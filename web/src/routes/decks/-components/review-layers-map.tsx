import { ChevronRight } from 'lucide-react'

import type { LayerGroup, RailEntry } from '@/lib/review-rail'
import { getLayerAt, getTicketAt } from '@/lib/review-tree'
import type { RenderedReview } from '@/lib/view-types'

import { getLayerSize } from './review-layer-card'
import type { Here, LayersViewProps } from './review-layers-props'

const PERCENT = 100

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

  const part = layer?.sublayer ?? null

  return part === null
    ? `Layer ${ticket.address} ${of}`
    : `Layer ${ticket.address} ${of} · part ${String(part)} of ${String(ticket.sublayers)}`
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

export { getHere, getTicket, isHereIn, LayersMap }
