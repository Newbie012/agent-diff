import { Check, ChevronRight } from 'lucide-react'

import { useKeepInView } from '@/hooks/use-keep-in-view'
import { nameLayers } from '@/lib/layer-names'
import { fileKey, getLayerAt, READ_LAYERS } from '@/lib/review-tree'
import type { LayerGroup } from '@/lib/review-tree'
import type { RenderedReview, RenderedReviewFile } from '@/lib/view-types'

import { RailLead } from './layer-intro'
import { getLayerSize, LayerFiles, LayerRow } from './review-layer-card'
import { NextLayer, OrderNotice, QuestionFirst } from './review-layer-notices'
import { isLayerOpen } from './review-state'
import type { ReviewState } from './review-state'

interface LayersViewProps {
  block: RenderedReview
  groups: LayerGroup[]
  done: LayerGroup[]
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

/** The layer the reader is in: the cursor's, else the one that holds the open file. */
const getHere = ({ state, groups }: Pick<LayersViewProps, 'state' | 'groups'>) =>
  getLayerAt(state.cursor) ?? groups.find((group) => group.all.includes(state.selected))?.index ?? 0

/** The whole branch at a glance: a segment per layer, sized by its files, green as it is read. */
const LayersMap = (props: LayersViewProps & { here: number }) => {
  const sizes = props.groups.map((group) => ({
    group,
    size: getLayerSize(group, props.block.layers[group.index], props.isReadIn),
  }))

  return (
    <>
      {/* The map and where you are stay pinned; the agent's summary scrolls away under them. */}
      <div
        className='sticky -top-2 z-3 -mx-2 -mt-2 grid h-14 content-center gap-2 border-b border-border bg-wash px-4'
        data-pinned
      >
        <div aria-hidden className='flex gap-0.5'>
          {sizes.map(({ group, size }) => (
            <span
              className='layer-seg'
              data-here={group.index === props.here ? '' : undefined}
              key={group.key}
              ref={(node) => {
                node?.style.setProperty('--size', String(Math.max(size.count, 1)))

                node?.style.setProperty(
                  '--fill',
                  `${String(size.count === 0 ? 0 : (size.read * PERCENT) / size.count)}%`,
                )
              }}
            />
          ))}
        </div>
        <div className='flex items-center justify-between text-xs text-subtle tabular-nums'>
          <span>{`Layer ${String(props.here + 1)} of ${String(props.groups.length)}`}</span>
          <span className='max-md:hidden'>
            {`${String(sizes.reduce((sum, one) => sum + one.size.read, 0))} of ${String(sizes.reduce((sum, one) => sum + one.size.count, 0))} files`}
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

/** The read layers show when the reader opened them, or when the cursor is in one of them. */
const isReadFoldOpen = (props: Pick<LayersViewProps, 'state' | 'done'>) =>
  isLayerOpen(props.state, READ_LAYERS) ||
  props.done.some((group) => group.index === getLayerAt(props.state.cursor))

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

  const count = props.done.reduce((sum, group) => sum + group.all.length, 0)
  const isCursor = props.state.cursor === READ_LAYERS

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
        {`${props.done.length === 1 ? 'Layer' : 'Layers'} ${nameLayers(props.done)} read`}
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
    <div className='mb-0.5'>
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

/**
 * The reading order: a map of the branch, then each layer with its size and what is left to read.
 * Read layers fold into one row; on a layer's last file the next layer is offered in place of
 * its row.
 */
const ReviewLayers = (props: LayersViewProps) => {
  const { containerRef, register } = useKeepInView(props.state.cursor)
  const here = getHere(props)
  const doneKeys = new Set(props.done.map((group) => group.key))
  const rest = props.groups.filter((group) => !doneKeys.has(group.key))
  const isReadOpen = isReadFoldOpen(props)
  const shown = isReadOpen ? [...props.done, ...rest] : rest
  const ending = shown.find((group) => isOnLastFile(group, props.state.cursor))
  const next = ending === undefined ? undefined : shown[shown.indexOf(ending) + 1]

  const card = (group: LayerGroup) =>
    group === next ? (
      <NextLayer
        group={group}
        key={group.key}
        onPick={() => {
          props.onPickLayer(group.key)
        }}
        size={getLayerSize(group, props.block.layers[group.index], props.isReadIn)}
      />
    ) : (
      <LayerCard group={group} key={group.key} props={props} register={register} />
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
        here={here}
        onPickFile={props.onPickFile}
      />
      {props.done.length > 0 ? <ReadFold props={props} register={register} /> : null}
      {props.done.length > 0 ? (
        <div className='fold' data-open={isReadOpen ? '' : undefined} inert={!isReadOpen}>
          <div>{props.done.map((group) => card(group))}</div>
        </div>
      ) : null}
      {rest.map((group) => card(group))}
    </nav>
  )
}

export { ReviewLayers }
