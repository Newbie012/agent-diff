import type { CommentMark, FileMark, LineMark, ThreadStand } from './mark-types.ts'
import type { RenderedRow, ReviewLayer, ReviewThread } from './view-types.ts'

const STAND_MARKS: Record<ThreadStand, string> = {
  gone: '',
  settled: '✓',
  filed: '○',
  waiting: '◎',
  answered: '●',
  asked: '◉',
}

const STAND_TITLES: Record<ThreadStand, string> = {
  gone: 'Removed',
  settled: 'Settled',
  filed: 'Not picked up',
  waiting: 'Picked up, no answer',
  answered: 'Answered, not settled',
  asked: 'Waiting on you',
}

const STAND_COUNTED: Record<ThreadStand, string> = {
  gone: 'removed',
  settled: 'settled',
  filed: 'not picked up',
  waiting: 'picked up',
  answered: 'answered',
  asked: 'waiting on you',
}

const NO_MARK: CommentMark = { open: 0, stand: 'gone' }

/** A file's mark in the file tree, as `comment list` counts it. */
const getFileMark = (
  marks: readonly FileMark[],
  path: string,
): CommentMark & { settled?: number } => marks.find((mark) => mark.path === path) ?? NO_MARK

/** A file's mark in a layer: its part's open comments, as `layers show` counts them. */
const getPartMark = (layer: ReviewLayer | undefined, path: string): CommentMark =>
  layer?.parts.find((part) => part.path === path) ?? NO_MARK

/** A mark's tooltip: "2 comments · the loudest waiting on you", or "3 settled" with none open. */
const getMarkSaid = ({ open, stand, settled = 0 }: CommentMark & { settled?: number }) =>
  open === 0 && stand === 'settled'
    ? `${String(settled)} settled`
    : `${String(open)} ${open === 1 ? 'comment' : 'comments'} · ${open === 1 ? '' : 'the loudest '}${STAND_COUNTED[stand]}`

/** What a row's gutter shows: the mark adiff gives its line, and the settled threads on it. */
interface RowMark {
  stand: ThreadStand
  settled: number
}

const getRowAt = (rows: readonly RenderedRow[], side: 'old' | 'new', line: number) =>
  rows.findIndex((row) => (side === 'new' ? row.new : row.old) === line)

type LayerThread = Pick<ReviewThread, 'file' | 'side' | 'end' | 'isMovedPast' | 'layers'>

/** In the layers rail, a line keeps its mark only while a thread read in the open layer sits on it. */
const isInLayer = (
  mark: LineMark,
  { threads, layer }: { threads: readonly LayerThread[]; layer: number | null },
) =>
  layer === null ||
  threads.some(
    (thread) =>
      thread.file === mark.path &&
      thread.side === mark.side &&
      thread.end === mark.line &&
      !thread.isMovedPast &&
      thread.layers.includes(layer + 1),
  )

/**
 * The gutter's marks by row: each line's mark as adiff decides it (in the layers rail only the
 * open layer's lines, `layer` from 0), and a held draft as not picked up until adiff has it.
 */
const getRowMarks = ({
  lineMarks,
  threads,
  drafts,
  path,
  rows,
  layer,
}: {
  lineMarks: readonly LineMark[]
  threads: readonly LayerThread[]
  drafts: readonly Pick<ReviewThread, 'file' | 'end'>[]
  path: string
  rows: readonly RenderedRow[]
  layer: number | null
}) => {
  const found = new Map<number, RowMark>()

  lineMarks
    .filter((mark) => mark.path === path && isInLayer(mark, { threads, layer }))
    .forEach((mark) => {
      const at = getRowAt(rows, mark.side, mark.line)

      if (at !== -1) {
        found.set(at, { stand: mark.stand, settled: mark.settled })
      }
    })

  drafts
    .filter((draft) => draft.file === path)
    .forEach((draft) => {
      const at = getRowAt(rows, 'new', draft.end)
      const mark = found.get(at)

      if (at !== -1) {
        found.set(at, {
          stand: mark === undefined || mark.stand === 'settled' ? 'filed' : mark.stand,
          settled: mark?.settled ?? 0,
        })
      }
    })

  return found
}

export type { RowMark }

export { getFileMark, getMarkSaid, getPartMark, getRowMarks, NO_MARK, STAND_MARKS, STAND_TITLES }
