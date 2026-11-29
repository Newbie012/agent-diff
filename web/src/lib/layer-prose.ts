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

/** The layer's intro: the first piece of its note, read over the file adiff places it at. */
const getIntro = (layer: ReviewLayer): LayerIntro | null => {
  const [first] = layer.prose
  const [lead, ...rest] = getLines(first?.markdown ?? '')

  return lead === undefined || first === undefined
    ? null
    : {
        lead,
        points: rest.filter((line) => !HOW_TO.test(line)),
        howTo: rest.filter((line) => HOW_TO.test(line)),
        path: first.path,
      }
}

/** The pieces after the intro that adiff places in this file, in the order of their lines. */
const getFileNotes = (layer: ReviewLayer, path: string): LayerProse[] =>
  layer.prose
    .slice(1)
    .filter((piece) => piece.path === path)
    .toSorted((one, other) => one.line - other.line || Number(one.after) - Number(other.after))

export { getFileNotes, getIntro, getLines, unbold }
export type { LayerIntro }
