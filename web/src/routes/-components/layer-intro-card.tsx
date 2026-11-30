import type { ReactNode } from 'react'

import { unbold } from '@/lib/layer-prose'
import type { LayerIntro } from '@/lib/layer-prose'
import type { LayerProse, RenderedReview, ReviewTicket } from '@/lib/view-types'

import { countFiles, NUMBERED } from './layer-intro-rules'
import type { Facts } from './layer-intro-rules'
import { NoteGlyph, Words } from './layer-note'
import { shortCount } from './line-counts'

const Points = ({ points }: { points: string[] }) =>
  points.length === 0 ? null : (
    <ul className='m-0 grid list-none gap-1.25 p-0'>
      {points.map((point) => (
        <li
          className='flex gap-2.5 text-sm text-pretty text-muted-foreground max-md:text-base'
          key={point}
        >
          <span aria-hidden className='mt-2.25 size-1 shrink-0 rounded-full bg-subtle' />
          <span>
            <Words isChipped text={point} />
          </span>
        </li>
      ))}
    </ul>
  )

/** A ticket's intro lists its parts where a layer lists its points: number, title, size. */
const Parts = ({ block, ticket }: { block: RenderedReview; ticket: ReviewTicket }) => (
  <ul className='m-0 mt-0.5 grid list-none gap-0.5 p-0'>
    {ticket.layers.map((position) => {
      const layer = block.layers[position - 1]

      return layer === undefined ? null : (
        <li
          className='flex items-baseline gap-2 text-sm/5.5 text-muted-foreground max-md:text-base'
          key={layer.address}
        >
          <span className='w-7.5 shrink-0 font-mono text-xs/5.5 text-subtle'>{layer.address}</span>
          <span className='min-w-0 flex-1 wrap-anywhere'>{layer.title}</span>
          <span className='shrink-0 text-xs whitespace-nowrap text-subtle tabular-nums'>
            {`${String(countFiles(block, layer).length)} files · `}
            <span className='text-sign-add'>{`+${shortCount(layer.added)}`}</span>
          </span>
        </li>
      )
    })}
  </ul>
)

/** The intro beside it: how to read the layer, what it holds, and folding it away. */
const IntroSide = ({
  intro,
  facts,
  onFold,
}: {
  intro: LayerIntro
  facts: Facts
  onFold: () => void
}) => (
  <div className='flex flex-col gap-3.5 border-s border-border ps-5 max-md:border-s-0 max-md:border-t max-md:ps-0 max-md:pt-4'>
    {intro.howTo.length === 0 ? null : (
      <div>
        <p className='m-0 mb-1 text-xs text-subtle'>How to read it</p>
        {intro.howTo.map((line) => (
          <p className='m-0 text-sm text-foreground max-md:text-base' key={line}>
            <Words isChipped text={line} />
          </p>
        ))}
      </div>
    )}
    <p className='m-0 grid gap-0.75 text-xs text-muted-foreground tabular-nums'>
      <span>
        {`${String(facts.count)} files · `}
        <span className='text-sign-add'>{`+${shortCount(facts.added)}`}</span>
      </span>
      <span>{facts.detail}</span>
    </p>
    <button
      className='inline-flex h-7.5 press items-center self-start rounded-md bg-foreground/9 px-3 text-ui font-medium hover:bg-foreground/14 max-md:h-12 max-md:justify-center max-md:self-stretch max-md:text-base'
      onClick={onFold}
      type='button'
    >
      Got it
    </button>
  </div>
)

interface CardProps {
  address: string
  eyebrow: string
  title: string
  intro: LayerIntro
  facts: Facts
  /** What the intro lists under its lead: a layer's points, a ticket's parts. */
  children: ReactNode
  onFold: () => void
}

/** An intro, over its first file: read once, as the layer or ticket starts, then folded to a line. */
const IntroCard = (props: CardProps) => (
  <section
    aria-label={`Layer ${props.address} intro`}
    className='mx-5 mt-4 layer-intro animate-enter rounded-xl border border-border bg-wash px-5 pt-4.5 pb-4 max-md:mx-3 max-md:mt-3 max-md:p-4'
  >
    <div className='grid max-w-155 content-start gap-2'>
      <p className='m-0 text-xs wrap-anywhere text-subtle tabular-nums'>{props.eyebrow}</p>
      <h2 className='m-0 text-lg font-semibold tracking-tight text-balance wrap-anywhere'>
        {props.title.replace(NUMBERED, '')}
      </h2>
      <p className='m-0 mb-0.5 text-base text-foreground max-md:text-base'>
        <Words isChipped text={props.intro.lead} />
      </p>
      {props.children}
    </div>
    <IntroSide facts={props.facts} intro={props.intro} onFold={props.onFold} />
  </section>
)

/** A folded intro: one line that opens it again. */
const IntroStrip = ({
  address,
  title,
  lead,
  onOpen,
}: {
  address: string
  title: string
  lead: string
  onOpen: () => void
}) => (
  <div className='px-5 pt-3 max-md:px-3'>
    <button
      className='flex h-9 w-full items-center gap-2.5 rounded-lg border border-border bg-wash px-3 text-start text-ui text-muted-foreground hover:bg-row-hover hover:text-foreground max-md:h-11'
      onClick={onOpen}
      type='button'
    >
      <span className='font-mono text-xs text-subtle'>{address}</span>
      <b className='max-w-1/2 truncate font-medium text-foreground'>
        {title.replace(NUMBERED, '').split(':')[0]}
      </b>
      <span className='min-w-0 flex-1 truncate'>{lead}</span>
      <span className='text-xs whitespace-nowrap text-subtle'>Show intro</span>
    </button>
  </div>
)

/** Where adiff places a piece: before a line, or after the last line it explains. */
const getPlaceSaid = (piece: LayerProse) =>
  `${piece.after ? 'After' : 'Before'} line ${String(piece.line)}`

/** What the layer's note says in this file, right above its code, each piece at its line. */
const FileNoteBox = ({ notes }: { notes: LayerProse[] }) => (
  <aside
    aria-label='Note on this file'
    className='mx-5 mt-3 grid file-note animate-enter gap-2 rounded-lg bg-foreground/4.5 px-4 pt-3 pb-3.25 max-md:mx-3'
  >
    {notes.map((piece) => (
      <div key={`${String(piece.line)}:${String(piece.after)}:${piece.markdown}`}>
        <p className='m-0 mb-1 flex items-center gap-1.5 font-mono text-2xs text-subtle'>
          <NoteGlyph className='size-3 shrink-0' />
          {getPlaceSaid(piece)}
        </p>
        <p className='m-0 max-w-160 text-sm text-pretty max-md:text-base'>
          <Words isChipped text={unbold(piece.markdown.trim())} />
        </p>
      </div>
    ))}
  </aside>
)

export { FileNoteBox, IntroCard, IntroStrip, Parts, Points }
