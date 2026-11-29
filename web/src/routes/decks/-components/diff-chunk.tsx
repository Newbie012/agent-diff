import { memo, useCallback, useMemo, useState } from 'react'

import { useLatest } from '@/hooks/use-latest'
import { useMountedChunks } from '@/hooks/use-mounted-chunks'
import type { LiveState } from '@/lib/live-schema'
import type { RowMark } from '@/lib/thread-stand'
import type { PlacedThread } from '@/lib/threads'
import type { RenderedRow } from '@/lib/view-types'

import { DiffRow, RowThreads } from './diff-row'
import type { FileSelection } from './diff-row'
import type { ThreadActions } from './line-thread'
import { useSettledHere } from './settled-list'

/**
 * A long diff renders in chunks of rows. The first few mount at once and the rest follow in
 * background transitions, the browser lays out and paints only the chunks near the view, and a
 * chunk rerenders only when something on its own rows changed.
 */
const CHUNK_ROWS = 64
const FIRST_CHUNKS = 4
const STEP_CHUNKS = 8
const TAB_WIDTH = 2

interface Span {
  from: number
  to: number
}

/** The gutter's marks by row, as adiff decides them. */
type LineMarks = ReadonlyMap<number, RowMark>

interface RowMarks {
  selection: FileSelection
  cursorRow: number | null
  isWrapped: boolean
  editorLinks: readonly (string | null)[]
  lineMarks: LineMarks
  byRow: ReadonlyMap<number, PlacedThread[]>
  rooms: ReadonlySet<number>
}

interface ChunkProps extends RowMarks {
  rows: RenderedRow[]
  start: number
  sig: string
  isBusy: boolean
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}

const chunkOf = (index: number | null | undefined) =>
  index === null || index === undefined ? 0 : Math.floor(index / CHUNK_ROWS) + 1

const getWidest = (rows: RenderedRow[]) =>
  Math.max(
    0,
    ...rows.map((row) => row.code.length + (row.code.match(/\t/gu)?.length ?? 0) * (TAB_WIDTH - 1)),
  )

const setVariables = (values: Record<string, number>) => (node: HTMLDivElement | null) => {
  Object.entries(values).forEach(([name, value]) => {
    node?.style.setProperty(name, String(value))
  })
}

const ChunkRows = ({ rows, start, deck, live, revision, actions, ...marks }: ChunkProps) => {
  const settledHere = useSettledHere(marks.lineMarks)

  return (
    <div
      className='diff-chunk'
      ref={setVariables({ '--rows': rows.length, '--chars': getWidest(rows) })}
    >
      {rows.map((row, offset) => {
        const index = start + offset

        return (
          <div className='contents' key={`${String(index)}-${String(row.old)}-${String(row.new)}`}>
            <DiffRow
              editorHref={marks.editorLinks[index] ?? null}
              index={index}
              isCursor={marks.cursorRow === index}
              isWrapped={marks.isWrapped}
              row={row}
              mark={marks.lineMarks.get(index)}
              selection={marks.selection}
            />
            <RowThreads
              actions={actions}
              cursorLine={marks.cursorRow === null ? null : rows[marks.cursorRow - start]?.new}
              deck={deck}
              hasRoom={marks.rooms.has(index)}
              index={index}
              live={live}
              revision={revision}
              selection={marks.selection}
              settledHere={settledHere(index)}
              threads={marks.byRow.get(index) ?? []}
            />
          </div>
        )
      })}
    </div>
  )
}

const RowChunk = memo(
  ChunkRows,
  (before, after) =>
    before.rows === after.rows &&
    before.sig === after.sig &&
    (!after.isBusy ||
      (before.live === after.live &&
        before.revision === after.revision &&
        before.actions === after.actions &&
        before.selection === after.selection)),
)

const inChunk = (index: number | null, { from, to }: Span) =>
  index !== null && index >= from && index < to ? index : null

const rangeIn = (selected: readonly [number, number] | null, { from, to }: Span) => {
  if (selected === null) {
    return ''
  }

  const low = Math.max(from, Math.min(...selected))
  const high = Math.min(to - 1, Math.max(...selected))

  return low <= high ? `${String(low)}-${String(high)}` : ''
}

const getRowMark = (marks: RowMarks, index: number) => {
  const mark = marks.lineMarks.get(index)

  return [
    marks.editorLinks[index] ?? '',
    mark === undefined ? '' : JSON.stringify(mark),
    String(marks.byRow.get(index)?.length ?? 0),
    marks.rooms.has(index) ? 'room' : '',
  ].join('|')
}

/** Everything a chunk's rows show beyond the rows themselves, as one string to compare. */
const getChunkSig = (marks: RowMarks, span: Span) => {
  const rows: string[] = []

  for (let index = span.from; index < span.to; index += 1) {
    rows.push(getRowMark(marks, index))
  }

  return [
    String(marks.isWrapped),
    String(inChunk(marks.cursorRow, span)),
    rangeIn(marks.selection.selected, span),
    String(inChunk(marks.selection.composerAt, span)),
    rows.join(','),
  ].join(';')
}

/** A chunk holding a thread or the comment box rerenders with the comments, not only its sig. */
const isChunkBusy = (marks: RowMarks, span: Span) => {
  for (let index = span.from; index < span.to; index += 1) {
    if (marks.byRow.has(index) || marks.rooms.has(index)) {
      return true
    }
  }

  return inChunk(marks.selection.composerAt, span) !== null
}

/** The rows' own handlers, kept current for the chunks that did not rerender. */
const useSteadySelection = (selection: FileSelection) => {
  const latest = useLatest(selection)

  const handleStart = useCallback(
    (row: number) => {
      latest.current.handleStart(row)
    },
    [latest],
  )

  const handleMove = useCallback(
    (row: number) => {
      latest.current.handleMove(row)
    },
    [latest],
  )

  return { ...selection, handleStart, handleMove }
}

/** A row gets the comment box's room once the box has opened on it, so it closes in place. */
const useRooms = (composerAt: number | null, rows: RenderedRow[]) => {
  const [rooms, setRooms] = useState<{ rows: RenderedRow[]; at: ReadonlySet<number> }>({
    rows,
    at: new Set(),
  })

  const known = rooms.rows === rows ? rooms.at : new Set<number>()

  if (composerAt === null || known.has(composerAt)) {
    return known
  }

  const next = new Set([...known, composerAt])

  setRooms({ rows, at: next })

  return next
}

const useChunks = (rows: RenderedRow[]) =>
  useMemo(() => {
    const made: { start: number; rows: RenderedRow[] }[] = []

    for (let start = 0; start < rows.length; start += CHUNK_ROWS) {
      made.push({ start, rows: rows.slice(start, start + CHUNK_ROWS) })
    }

    return made
  }, [rows])

const getWanted = (marks: Pick<RowMarks, 'selection' | 'cursorRow' | 'byRow'>) =>
  Math.max(
    chunkOf(marks.cursorRow),
    chunkOf(marks.selection.selected === null ? null : Math.max(...marks.selection.selected)),
    chunkOf(marks.selection.composerAt),
    ...[...marks.byRow.keys()].map((index) => chunkOf(index)),
  )

interface DiffChunksProps extends Omit<RowMarks, 'rooms'> {
  rows: RenderedRow[]
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}

const DiffChunks = ({ rows, deck, live, revision, actions, ...given }: DiffChunksProps) => {
  const steady = useSteadySelection(given.selection)
  const rooms = useRooms(given.selection.composerAt, rows)
  const chunks = useChunks(rows)
  const marks = { ...given, rooms }

  const mounted = useMountedChunks(chunks.length, {
    wanted: getWanted(marks),
    first: FIRST_CHUNKS,
    step: STEP_CHUNKS,
  })

  const rest = chunks.slice(mounted).reduce((sum, chunk) => sum + chunk.rows.length, 0)

  return (
    <>
      {chunks.slice(0, mounted).map((chunk) => {
        const span = { from: chunk.start, to: chunk.start + chunk.rows.length }
        const isBusy = isChunkBusy(marks, span)

        return (
          <RowChunk
            {...marks}
            actions={actions}
            deck={deck}
            isBusy={isBusy}
            key={`chunk-${String(chunk.start)}`}
            live={live}
            revision={revision}
            rows={chunk.rows}
            selection={isBusy ? given.selection : steady}
            sig={getChunkSig(marks, span)}
            start={chunk.start}
          />
        )
      })}
      {rest === 0 ? null : (
        <div aria-hidden className='diff-rows-later' ref={setVariables({ '--rows': rest })} />
      )}
    </>
  )
}

export { DiffChunks }
export type { LineMarks }
