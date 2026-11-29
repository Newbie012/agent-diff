import { Check, ChevronRight } from 'lucide-react'

import { useKeepInView } from '@/hooks/use-keep-in-view'
import { nameLayers } from '@/lib/layer-names'
import { getEntryGroups } from '@/lib/review-rail'
import type { RailEntry } from '@/lib/review-rail'
import { getLayerAt, READ_LAYERS } from '@/lib/review-tree'

import { EntryCard, getUpNext } from './review-layer-cards'
import { OrderNotice, QuestionFirst } from './review-layer-notices'
import { getHere, isHereIn, LayersMap } from './review-layers-map'
import type { LayersViewProps, Register } from './review-layers-props'
import { isLayerOpen } from './review-state'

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
