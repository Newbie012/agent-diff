import { getFileNotes, getIntro, toIntro } from '@/lib/layer-prose'
import { setIntroFolded } from '@/lib/review-prefs-store'
import type { RenderedReview, ReviewLayer, ReviewTicket } from '@/lib/view-types'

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
  removed: number
  detail: string
}

/** How many of a layer's files have a note, in words that fit the counts. */
const getNotedSaid = (noted: number, count: number) => {
  if (noted === 0) {
    return count === 1 ? 'The file has no note' : 'No file has a note'
  }

  if (noted === count) {
    return count === 1 ? 'The file has a note' : 'Every file has a note'
  }

  return `${String(noted)} of ${String(count)} files ${noted === 1 ? 'has' : 'have'} a note`
}

const getLayerFacts = (block: RenderedReview, layer: ReviewLayer): Facts => {
  const files = countFiles(block, layer)
  const noted = files.filter((file) => getFileNotes(layer, file.path).length > 0).length

  return {
    count: files.length,
    added: layer.added,
    removed: layer.removed,
    detail: getNotedSaid(noted, files.length),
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

/**
 * The first part of a ticket waits as a line while the ticket's intro shows as a card above it, so
 * the reader meets one card at a time.
 */
const isHeld = (block: RenderedReview, layer: ReviewLayer, introsFolded: readonly string[]) => {
  const ticket = getTicketOf(block, layer)

  return (
    ticket !== undefined &&
    getFirstPart(block, ticket)?.layer === layer &&
    toIntro(ticket.note, '') !== null &&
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

export {
  countFiles,
  getEyebrow,
  getFirstFile,
  getFirstPart,
  getIntroKey,
  getLayerFacts,
  getPartsRead,
  getTicketKey,
  getTicketOf,
  isHeld,
  NUMBERED,
  openIntro,
}

export type { Facts }
