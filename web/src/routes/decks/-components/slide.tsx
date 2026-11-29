import { useState } from 'react'

import type { LiveState } from '@/lib/live-schema'
import { cn } from '@/lib/utils'
import type { OptionView, PointView, RenderedBlock } from '@/lib/view-types'

import { Markdown } from './markdown'
import { Blocks } from './slide-blocks'

interface SlideProps {
  deck: string
  view: PointView
  live: LiveState
  shown: OptionView | null
}

interface Showing {
  key: string
  label: string | null
  blocks: RenderedBlock[]
}

interface ShowingProps {
  deck: string
  view: PointView
  live: LiveState
  showing: Showing
}

const toShowing = (view: PointView, shown: OptionView | null): Showing =>
  shown?.blocks === undefined
    ? { key: '', label: null, blocks: view.blocks }
    : {
        key: shown.value,
        label: shown.label,
        blocks: [
          ...view.blocks.filter((block) => block.kind !== 'code' && block.kind !== 'review'),
          ...shown.blocks,
        ],
      }

const useCrossFade = (showing: Showing) => {
  const [current, setCurrent] = useState(showing)
  const [leaving, setLeaving] = useState<Showing | null>(null)

  if (current.key !== showing.key) {
    setLeaving(current)
    setCurrent(showing)
  }

  return {
    leaving,
    handleLeft: () => {
      setLeaving(null)
    },
  }
}

const ShowingBlocks = ({ deck, view, live, showing }: ShowingProps) => (
  <>
    {showing.label === null ? null : (
      <p className='m-0 text-xs text-subtle'>
        Showing: <span className='text-muted-foreground'>{showing.label}</span>
      </p>
    )}
    <Blocks blocks={showing.blocks} deck={deck} live={live} view={view} />
  </>
)

const SwappedBlocks = (props: ShowingProps) => {
  const { leaving, handleLeft } = useCrossFade(props.showing)

  return (
    <div className='grid grid-cols-1'>
      {leaving === null ? null : (
        <div
          aria-hidden
          className='pointer-events-none col-start-1 row-start-1 grid animate-fade-out grid-cols-1 content-start gap-4'
          inert
          key={`leaving-${leaving.key}`}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) {
              handleLeft()
            }
          }}
        >
          <ShowingBlocks {...props} showing={leaving} />
        </div>
      )}
      <div
        className={cn(
          'col-start-1 row-start-1 grid grid-cols-1 content-start gap-4',
          leaving !== null && 'animate-fade-in',
        )}
        key={`shown-${props.showing.key}`}
      >
        <ShowingBlocks {...props} />
      </div>
    </div>
  )
}

const Slide = ({ deck, view, live, shown }: SlideProps) => (
  <article className='mx-auto grid max-w-228 animate-enter grid-cols-1 gap-4' data-gallery-scope>
    <p className='m-0 text-sm text-muted-foreground'>{view.sectionTitle}</p>
    <h1 className='m-0 text-2xl/tight font-semibold tracking-tight'>{view.title}</h1>
    <Markdown className='[&>*:not(.deck-table-scroll)]:max-w-prose' deck={deck} text={view.prose} />
    <SwappedBlocks deck={deck} live={live} showing={toShowing(view, shown)} view={view} />
  </article>
)

export { Slide }
