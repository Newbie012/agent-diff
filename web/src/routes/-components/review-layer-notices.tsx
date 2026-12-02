import { ArrowRight, Check } from 'lucide-react'

import { KeyTip } from '@/components/icon-button'
import type { LayerGroup } from '@/lib/review-rail'
import { fileKey } from '@/lib/review-tree'
import { cn } from '@/lib/utils'
import type { RenderedReview } from '@/lib/view-types'

import { shortBase } from './review-chrome'
import { SizeSaid } from './review-layer-card'
import type { LayerSize } from './review-layer-card'

/**
 * The rail asks for an order: there is none yet, or it no longer covers the branch (stale, or some
 * changed lines are in no layer). Either way the fix is the same, the agent writes one.
 */
const Stale = ({
  title,
  said,
  isAsked,
  onReorder,
  action = 'Reorder',
  whileAsked = 'Asked the agent for a new order; it shows here when written',
}: {
  title: string
  said: string
  isAsked: boolean
  onReorder: () => void
  action?: string
  whileAsked?: string
}) => (
  <div className='mb-2 flex animate-enter items-start gap-2.5 rounded-lg bg-foreground/6 p-2.5'>
    <span aria-hidden className='grid h-5 w-3.5 shrink-0 place-items-center'>
      <span className='size-1.5 rounded-full bg-muted-foreground' />
    </span>
    <span className='grid min-w-0 flex-1 gap-0.5'>
      <span className='text-ui font-medium'>{title}</span>
      <span className='text-xs text-muted-foreground'>{isAsked ? whileAsked : said}</span>
    </span>
    {isAsked ? (
      <span className='inline-flex h-6 shrink-0 items-center gap-1.5 px-2 text-xs font-medium text-success max-md:h-11 max-md:text-sm'>
        <Check aria-hidden className='size-3' strokeWidth={3} />
        Asked
      </span>
    ) : (
      <KeyTip keys={['L']}>
        <button
          className='inline-flex h-6 shrink-0 press items-center gap-1.5 rounded-md bg-foreground/9 px-2 text-xs font-medium max-md:h-11 max-md:rounded-xl max-md:px-4 max-md:text-sm'
          onClick={onReorder}
          type='button'
        >
          {action}
        </button>
      </KeyTip>
    )}
  </div>
)

/** A question from the agent goes ahead of the plan: it names the layer that holds it. */
const QuestionFirst = (props: {
  block: RenderedReview
  groups: LayerGroup[]
  /** Whether the reader is in the layer at this position, from 1, or its ticket. */
  isHere: (position: number) => boolean
  onPickFile: (key: string, path: string) => void
}) => {
  const asked = props.block.threads.find((thread) => thread.stand === 'asked')
  const [first] = asked?.layers ?? []
  const group = props.groups.find((each) => first !== undefined && each.index === first - 1)

  if (
    asked === undefined ||
    group === undefined ||
    asked.layers.some((position) => props.isHere(position))
  ) {
    return null
  }

  return (
    <button
      className='mb-2 flex w-full animate-enter items-start gap-2.5 rounded-lg border border-stand-asked/40 p-2.5 text-start transition-colors duration-150 hover:bg-row-hover'
      onClick={() => {
        props.onPickFile(fileKey(group.index, asked.file), asked.file)
      }}
      type='button'
    >
      <span aria-hidden className='grid h-5 w-3.5 shrink-0 place-items-center text-stand-asked'>
        ◉
      </span>
      <span className='grid min-w-0 flex-1 gap-0.5'>
        <span className='text-ui font-medium'>Up next: a question for you</span>
        <span className='text-xs wrap-anywhere text-muted-foreground'>
          {`in ${group.address} · ${group.title}, before the plan’s next layer`}
        </span>
      </span>
      <ArrowRight aria-hidden className='mt-0.5 size-3.5 shrink-0 text-muted-foreground' />
    </button>
  )
}

const SHORT = 7

/** A ref the agent named, with its commit; a ref that is a commit, once. */
const getRefSaid = (ref: string, at: string) =>
  at.startsWith(ref) ? at.slice(0, SHORT) : `${ref} (${at.slice(0, SHORT)})`

/** In a stack: refs that moved since the order was written, named by their layers. */
const getMovedTitle = (moved: RenderedReview['moved']) => {
  const [only] = moved

  return moved.length === 1 && only !== undefined
    ? `Layer ${only.address}'s ref moved`
    : `${String(moved.length)} layers' refs moved`
}

/**
 * Why the order may need redoing: a stacked layer's ref moved, it is stale, the stack stops short
 * of the branch, or some changed lines are in no layer.
 */
const OrderNotice = ({
  block,
  isAsked,
  onReorder,
}: {
  block: RenderedReview
  isAsked: boolean
  onReorder: () => void
}) => {
  if (block.moved.length > 0) {
    return (
      <Stale
        isAsked={isAsked}
        onReorder={onReorder}
        said={`${block.moved.length === 1 ? 'It' : 'Each'} still shows the commits the order names; a new order reads the new ones`}
        title={getMovedTitle(block.moved)}
      />
    )
  }

  if (block.isLayersStale) {
    return (
      <Stale
        isAsked={isAsked}
        onReorder={onReorder}
        said='The branch moved on after it was written'
        title='Order is out of date'
      />
    )
  }

  if (block.stackEnd !== null) {
    const { ref, at, head } = block.stackEnd

    return (
      <Stale
        isAsked={isAsked}
        onReorder={onReorder}
        said={`It ends at ${getRefSaid(ref, at)}; the commits after it, up to ${head.slice(0, SHORT)}, are in no layer`}
        title='The stack stops short of the branch'
      />
    )
  }

  const lines = block.unclaimedLines

  return lines === 0 ? null : (
    <Stale
      isAsked={isAsked}
      onReorder={onReorder}
      said='No layer claims them yet; a new order places them'
      title={`${String(lines)} changed ${lines === 1 ? 'line is' : 'lines are'} in no layer`}
    />
  )
}

/** `s` on a branch with no layers: what layers are, and the agent to write them. */
const NoLayers = ({
  files,
  isAsked,
  onAsk,
}: {
  files: number
  isAsked: boolean
  onAsk: () => void
}) => (
  <Stale
    action='Write them'
    isAsked={isAsked}
    onReorder={onAsk}
    said={`The agent can split these ${String(files)} files into layers to read in order, each with a note on how to read it`}
    title={isAsked ? 'An agent is writing layers' : 'No layers yet'}
    whileAsked='They show here when written; keep reading meanwhile'
  />
)

/**
 * On a layer's last file: where `]` goes next, in place of that layer's own row. Inside a ticket
 * it offers the next part ("End of part 2.1"), set in with the parts; on a ticket's last part, the
 * layer after the whole ticket ("End of layer 2").
 */
const NextLayer = ({
  said,
  name,
  size,
  isPart = false,
  onPick,
}: {
  said: string
  name: string
  size: Pick<LayerSize, 'count' | 'added' | 'removed'>
  isPart?: boolean
  onPick: () => void
}) => (
  <div className={cn(isPart && 'ps-6.5')}>
    <KeyTip keys={[']']}>
      <button
        // It comes into view together with the last file it follows.
        data-keep-visible
        className='my-1.5 ms-6 next-layer animate-enter items-center gap-x-2 rounded-lg border border-border bg-background px-2.5 py-2 text-start hover:bg-row-hover'
        onClick={onPick}
        type='button'
      >
        <span className='text-xs text-subtle'>{said}</span>
        <ArrowRight aria-hidden className='row-span-3 size-3.5 text-muted-foreground' />
        <span className='text-ui font-medium'>{name}</span>
        <SizeSaid size={size} />
      </button>
    </KeyTip>
  </div>
)

/** A branch with nothing against its base: what that means, and the way to another base. */
const NoChanges = ({ block, onBase }: { block: RenderedReview; onBase: () => void }) => (
  <div className='grid content-start justify-items-start gap-3 p-4' data-review-rail>
    <p className='m-0 text-sm text-muted-foreground'>
      <code className='font-mono text-foreground'>{block.branch}</code>
      {' changes no file against '}
      <code className='font-mono text-foreground'>{shortBase(block.base.label)}</code>.
    </p>
    <button
      className='inline-flex h-8 press items-center rounded-md bg-foreground/9 px-3 text-ui font-medium hover:bg-foreground/14 max-md:h-11 max-md:rounded-xl max-md:px-4'
      onClick={onBase}
      type='button'
    >
      Compare against another base
    </button>
  </div>
)

export { NextLayer, NoChanges, NoLayers, OrderNotice, QuestionFirst }
