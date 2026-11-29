import type { ReactNode } from 'react'

import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { getFileNotes, getIntro, getTicketIntro, unbold } from '@/lib/layer-prose'
import type { LayerIntro } from '@/lib/layer-prose'
import { setIntroFolded, setReviewPrefs } from '@/lib/review-prefs-store'
import { fileKey, getLayerAt } from '@/lib/review-tree'
import type { LayerProse, RenderedReview, ReviewLayer, ReviewTicket } from '@/lib/view-types'

import { LayerLead, NoteGlyph, Words } from './layer-note'
import { shortCount } from './line-counts'
import type { ReviewState } from './review-state'

/** An agent may number its titles (`3. Engine shell`); the card says the number already. */
const NUMBERED = /^\d+\.\s*/u

/** A layer's intro is folded per branch and layer, so a new order's layer opens fresh. */
const getIntroKey = (block: RenderedReview, layer: ReviewLayer) => `${block.branch}|${layer.title}`

/** A ticket's intro is folded apart from its parts', each read once. */
const getTicketKey = (block: RenderedReview, ticket: ReviewTicket) =>
  `${block.branch}|ticket|${ticket.title}`

/** The ticket a part sits under, as adiff rolls it up. */
const getTicketOf = (block: RenderedReview, layer: ReviewLayer) =>
  block.tickets.find((ticket) => ticket.number === layer.ticket)

/** The layer the rail reads in, when it reads by layers and the layer is one the agent wrote. */
const getOpenLayer = (block: RenderedReview, state: ReviewState) => {
  const index = state.isLayered ? getLayerAt(state.cursor) : null
  const layer = index === null ? undefined : block.layers[index]

  return layer === undefined || layer.isRemainder || index === null ? null : { index, layer }
}

/** Where the layer's intro is read: the file adiff places it at, else its first file in the diff. */
const getFirstFile = (block: RenderedReview, layer: ReviewLayer) => {
  const placed = getIntro(layer)?.path

  return block.files.some((file) => file.path === placed)
    ? placed
    : layer.files.find((path) => block.files.some((file) => file.path === path))
}

/** A ticket's first part, whose first file is where the ticket's intro is read. */
const getFirstPart = (block: RenderedReview, ticket: ReviewTicket) => {
  const [first] = ticket.layers
  const layer = first === undefined ? undefined : block.layers[first - 1]

  return first === undefined || layer === undefined ? null : { index: first - 1, layer }
}

/** The files of a layer this diff still has. */
const countFiles = (block: RenderedReview, layer: ReviewLayer) =>
  block.files.filter((file) => layer.files.includes(file.path))

/** What the intro's side says: the size, then a line on its notes, or on its parts. */
interface Facts {
  count: number
  added: number
  detail: string
}

const getLayerFacts = (block: RenderedReview, layer: ReviewLayer): Facts => {
  const files = countFiles(block, layer)
  const noted = files.filter((file) => getFileNotes(layer, file.path).length > 0).length

  return {
    count: files.length,
    added: layer.added,
    detail: `${String(noted)} of ${String(files.length)} files have a note`,
  }
}

/** How many of a ticket's parts adiff calls read, in the screen's word for a sublayer. */
const getPartsRead = ({ sublayers, sublayersDone }: ReviewTicket) => {
  if (sublayersDone === 0) {
    return `${String(sublayers)} parts, none read yet`
  }

  return sublayersDone === sublayers
    ? 'Every part read'
    : `${String(sublayersDone)} of ${String(sublayers)} parts read`
}

/** The small line over a layer's title: where it sits in the reading order. */
const getEyebrow = (block: RenderedReview, layer: ReviewLayer) => {
  const ticket = getTicketOf(block, layer)

  return ticket === undefined || layer.sublayer === null
    ? `Layer ${layer.address} of ${String(block.topLevel)}`
    : `Layer ${layer.address} · part ${String(layer.sublayer)} of ${String(ticket.sublayers)} in ${ticket.title}`
}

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
          <span className='min-w-0 flex-1'>{layer.title}</span>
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
      <p className='m-0 text-xs text-subtle tabular-nums'>{props.eyebrow}</p>
      <h2 className='m-0 text-lg font-semibold tracking-tight text-balance'>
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
      <b className='font-medium whitespace-nowrap text-foreground'>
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

/**
 * The first part of a ticket waits as a line while the ticket's intro shows as a card above it, so
 * the reader meets one card at a time.
 */
const isHeld = (block: RenderedReview, layer: ReviewLayer, introsFolded: readonly string[]) => {
  const ticket = getTicketOf(block, layer)

  return (
    ticket !== undefined &&
    getFirstPart(block, ticket)?.layer === layer &&
    getTicketIntro(ticket.note, '') !== null &&
    !introsFolded.includes(getTicketKey(block, ticket))
  )
}

/**
 * Opens a layer's intro. The first part of a ticket opens under the ticket's intro, folded, so the
 * ticket's card folds to let the part's show: one card at a time.
 */
const openIntro = (block: RenderedReview, layer: ReviewLayer) => {
  const ticket = getTicketOf(block, layer)

  if (ticket !== undefined && getFirstPart(block, ticket)?.layer === layer) {
    setIntroFolded(getTicketKey(block, ticket), true)
  }

  setIntroFolded(getIntroKey(block, layer), false)
}

/** The intro over the layer's first file: the card, or the line it folds to. */
const IntroPart = ({ block, layer }: { block: RenderedReview; layer: ReviewLayer }) => {
  const { introsFolded } = useReviewPrefs()
  const intro = getIntro(layer)
  const key = getIntroKey(block, layer)

  if (intro === null) {
    return null
  }

  return isHeld(block, layer, introsFolded) || introsFolded.includes(key) ? (
    <IntroStrip
      address={layer.address}
      lead={intro.lead}
      onOpen={() => {
        openIntro(block, layer)
      }}
      title={layer.title}
    />
  ) : (
    <IntroCard
      address={layer.address}
      eyebrow={getEyebrow(block, layer)}
      facts={getLayerFacts(block, layer)}
      intro={intro}
      onFold={() => {
        setIntroFolded(key, true)
      }}
      title={layer.title}
    >
      <Points points={intro.points} />
    </IntroCard>
  )
}

/** A ticket's intro, over its first part's first file: its note, then its parts. */
const TicketIntroPart = ({
  block,
  ticket,
  path,
}: {
  block: RenderedReview
  ticket: ReviewTicket
  path: string
}) => {
  const { introsFolded } = useReviewPrefs()
  const intro = getTicketIntro(ticket.note, path)
  const key = getTicketKey(block, ticket)

  if (intro === null) {
    return null
  }

  return introsFolded.includes(key) ? (
    <IntroStrip
      address={ticket.address}
      lead={intro.lead}
      onOpen={() => {
        setIntroFolded(key, false)
      }}
      title={ticket.title}
    />
  ) : (
    <IntroCard
      address={ticket.address}
      eyebrow={`Layer ${ticket.address} of ${String(block.topLevel)} · ${String(ticket.sublayers)} parts`}
      facts={{ count: ticket.files.length, added: ticket.added, detail: getPartsRead(ticket) }}
      intro={intro}
      onFold={() => {
        setIntroFolded(key, true)
      }}
      title={ticket.title}
    >
      <Points points={intro.points} />
      <Parts block={block} ticket={ticket} />
    </IntroCard>
  )
}

/** The intros over a layer's first file: its ticket's first, when this is the ticket's start. */
const Intros = ({
  block,
  layer,
  path,
}: {
  block: RenderedReview
  layer: ReviewLayer
  path: string
}) => {
  const ticket = getTicketOf(block, layer)
  const isTicketStart = ticket !== undefined && getFirstPart(block, ticket)?.layer === layer

  return (
    <>
      {isTicketStart ? <TicketIntroPart block={block} path={path} ticket={ticket} /> : null}
      <IntroPart block={block} layer={layer} />
    </>
  )
}

/**
 * The layer's note where it is read: its intro over the layer's first file, and each file's own
 * note over that file's code. The rail keeps only the intro's first sentence.
 */
const LayerNotes = ({
  block,
  state,
  path,
}: {
  block: RenderedReview
  state: ReviewState
  path: string
}) => {
  const { isNoted } = useReviewPrefs()
  const open = getOpenLayer(block, state)
  const notes = open === null ? [] : getFileNotes(open.layer, path)

  return !isNoted || open === null ? null : (
    <>
      {getFirstFile(block, open.layer) === path ? (
        <Intros block={block} layer={open.layer} path={path} />
      ) : null}
      {notes.length === 0 ? null : <FileNoteBox notes={notes} />}
    </>
  )
}

/** The open layer's lead in the rail; a click opens the whole intro over the layer's first file. */
const RailLead = ({
  block,
  index,
  selected,
  onPickFile,
}: {
  block: RenderedReview
  index: number
  selected: string
  onPickFile: (key: string, path: string) => void
}) => {
  const { isNoted, introsFolded } = useReviewPrefs()
  const layer = block.layers[index]
  const first = layer === undefined ? undefined : getFirstFile(block, layer)

  const isShown =
    layer !== undefined &&
    isNoted &&
    !introsFolded.includes(getIntroKey(block, layer)) &&
    !isHeld(block, layer, introsFolded) &&
    selected === first

  return (
    <LayerLead
      intro={layer === undefined ? null : getIntro(layer)}
      isIntroShown={isShown}
      isPart={(layer?.ticket ?? null) !== null}
      onOpenIntro={() => {
        if (layer !== undefined && first !== undefined) {
          openIntro(block, layer)
          setReviewPrefs({ isNoted: true })
          onPickFile(fileKey(index, first), first)
        }
      }}
    />
  )
}

/** An open ticket's lead in the rail, while none of its parts is open: its note's first line. */
const TicketLead = ({
  block,
  ticket,
  selected,
  onPickFile,
}: {
  block: RenderedReview
  ticket: ReviewTicket
  selected: string
  onPickFile: (key: string, path: string) => void
}) => {
  const { isNoted, introsFolded } = useReviewPrefs()
  const part = getFirstPart(block, ticket)
  const first = part === null ? undefined : getFirstFile(block, part.layer)
  const key = getTicketKey(block, ticket)

  return (
    <LayerLead
      intro={getTicketIntro(ticket.note, first ?? '')}
      isIntroShown={isNoted && !introsFolded.includes(key) && selected === first}
      onOpenIntro={() => {
        if (part !== null && first !== undefined) {
          setIntroFolded(key, false)
          setReviewPrefs({ isNoted: true })
          onPickFile(fileKey(part.index, first), first)
        }
      }}
    />
  )
}

export { LayerNotes, RailLead, TicketLead }
