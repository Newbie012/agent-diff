import type { LayerProse, ReviewLayer } from './view-types'

/** A sentence ends at ". " before a capital. */
const BREAK = /(?<=\.)\s+(?=[A-Z`?@(])/u

const LIST_MARK = /^[-•·*]\s+/u

const BOLD = /\*\*(?<words>[^*]+)\*\*/gu

/** Where a reading instruction starts: the line a reader acts on rather than learns from. */
const HOW_TO = /^Read\b/u

const unbold = (text: string) => text.replaceAll(BOLD, '$<words>')

/** A note's lines: the ones its writer broke, or else its sentences and clauses. */
const getLines = (note: string) =>
  (note.includes('\n') ? note.split('\n') : note.split(BREAK))
    .map((line) => unbold(line.trim().replace(LIST_MARK, '')))
    .filter((line) => line !== '')

interface LayerIntro {
  lead: string
  points: string[]
  /** How to read the layer: its lines that tell the reader what to do. */
  howTo: string[]
  /** The file adiff places the piece at, where the intro is read. */
  path: string
}

/** A note read as an intro: its first line leads, the lines that say how to read it go apart. */
const toIntro = (markdown: string, path: string): LayerIntro | null => {
  const [lead, ...rest] = getLines(markdown)

  return lead === undefined
    ? null
    : {
        lead,
        points: rest.filter((line) => !HOW_TO.test(line)),
        howTo: rest.filter((line) => HOW_TO.test(line)),
        path,
      }
}

/** The layer's intro: the first piece of its note, read over the file adiff places it at. */
const getIntro = (layer: ReviewLayer): LayerIntro | null => {
  const [first] = layer.prose

  return first === undefined ? null : toIntro(first.markdown, first.path)
}

/** A ticket's intro: its note, read over the first file of its first part. */
const getTicketIntro = (note: string, path: string) => toIntro(note, path)

/** The pieces after the intro that adiff places in this file, in the order of their lines. */
const getFileNotes = (layer: ReviewLayer, path: string): LayerProse[] =>
  layer.prose
    .slice(1)
    .filter((piece) => piece.path === path)
    .toSorted((one, other) => one.line - other.line || Number(one.after) - Number(other.after))

export { getFileNotes, getIntro, getLines, getTicketIntro, unbold }
export type { LayerIntro }
