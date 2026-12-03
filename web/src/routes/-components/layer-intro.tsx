import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { getFileNotes, getIntro, toIntro } from '@/lib/layer-prose'
import { setIntroFolded, setReviewPrefs } from '@/lib/review-prefs-store'
import { fileKey } from '@/lib/review-tree'
import type { RenderedReview, ReviewLayer, ReviewTicket } from '@/lib/view-types'

import { FileNoteBox, IntroCard, IntroStrip, Parts, Points } from './layer-intro-card'
import {
  getEyebrow,
  getFirstFile,
  getFirstPart,
  getIntroKey,
  getLayerFacts,
  getPartsRead,
  getTicketKey,
  getTicketOf,
  isHeld,
  openIntro,
} from './layer-intro-rules'
import { LayerLead } from './layer-note'
import { getShownLayer } from './review-layout'
import type { ReviewState } from './review-state'

/** The layer the rail reads in, when it reads by layers and the layer is one the agent wrote. */
const getOpenLayer = (block: RenderedReview, state: ReviewState) => {
  const index = getShownLayer(state, block.layers)
  const layer = index === null ? undefined : block.layers[index]

  return layer === undefined || layer.isRemainder || index === null ? null : { index, layer }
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
  const intro = toIntro(ticket.note, path)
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
      facts={{
        count: ticket.files.length,
        added: ticket.added,
        removed: ticket.removed,
        detail: getPartsRead(ticket),
      }}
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
      intro={toIntro(ticket.note, first ?? '')}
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
