import type { ReactNode } from 'react'

import type { LiveState } from '@/lib/live-schema'
import { placeThreads, splitSettled } from '@/lib/threads'
import type { PlacedThread } from '@/lib/threads'
import type { RenderedFile } from '@/lib/view-types'

import { DiffChunks } from './diff-chunk'
import type { LineMarks } from './diff-chunk'
import { FileHeader } from './diff-file-header'
import type { Counts } from './diff-file-header'
import { FoldContext, RunContext } from './diff-fold'
import type { OpenFold, ToggleRun } from './diff-fold'
import { LooseThreads } from './diff-row'
import type { FileSelection } from './diff-row'
import type { ThreadActions } from './line-thread'
import { SettledAround } from './settled-list'
import type { SettledAside } from './settled-list'

interface DiffFileProps {
  /** The file's own actions, shown in its header in place of the commits it is read at. */
  headActions?: ReactNode
  /** A slide frames each file; the review's diff is already a sheet of its own. */
  isFramed?: boolean
  /** Words over the code, under the header: a layer's notes on the file. */
  lead?: ReactNode
  /** The lines the header says the file adds and removes, as adiff counts them. */
  counts?: Counts | null
  cursorRow?: number | null
  scope?: ReactNode
  onCodeScroll?: (left: number) => void
  rowsRef?: (node: HTMLDivElement | null) => void
  editorLinks?: readonly (string | null)[]
  /** Opens lines out of a fold; a diff without it shows its folds closed. */
  onOpenFold?: OpenFold
  onToggleRun?: ToggleRun
  lineMarks?: LineMarks
  /** A review's settled threads take no row: the gutter marks their line and opens them. */
  settled?: SettledAside | null
  isWrapped?: boolean
  deck: string
  file: RenderedFile
  live: LiveState
  revision: number
  selection: FileSelection
  actions: ThreadActions
}

const NO_LINKS: readonly (string | null)[] = []
const NO_MARKS: LineMarks = new Map()
const NO_THREADS: ReadonlyMap<number, PlacedThread[]> = new Map()

/** The rows' open threads, and the settled ones apart when the review leaves them out of the rows. */
const getRowThreads = (byRow: Map<number, PlacedThread[]>, isAside: boolean) =>
  isAside ? splitSettled(byRow) : { open: byRow, settled: NO_THREADS }

/** Every line of a deleted file is a removed one: it has no new line numbers to show. */
const isGone = (rows: RenderedFile['rows']) =>
  rows.length > 0 && rows.every((row) => row.op === 'del' || row.op === 'gap')

/** A framed file draws its border; one with runs another layer explains gets the layer column. */
const getFileClass = (isFramed: boolean, rows: RenderedFile['rows']) =>
  [
    isFramed ? 'overflow-clip rounded-md border border-border' : '',
    rows.some((row) => row.quiet !== undefined) ? 'diff-quiet-runs' : '',
  ]
    .join(' ')
    .trim() || undefined

const DiffFile = ({
  deck,
  file,
  live,
  revision,
  selection,
  actions,
  headActions = null,
  isFramed = true,
  lead = null,
  counts = null,
  cursorRow = null,
  isWrapped = false,
  scope = null,
  onCodeScroll,
  rowsRef,
  editorLinks = NO_LINKS,
  onOpenFold,
  onToggleRun,
  lineMarks = NO_MARKS,
  settled = null,
}: DiffFileProps) => {
  const placed = placeThreads(file.rows, {
    comments: live.comments,
    path: file.path,
    revision,
  })

  const byRow = getRowThreads(placed.byRow, settled !== null)
  const shared = { deck, live, revision, actions }

  return (
    <div className={getFileClass(isFramed, file.rows)}>
      <div className='diff-file-head' data-review-head>
        <FileHeader
          actions={headActions}
          counts={counts}
          file={file}
          settled={settled?.count ?? 0}
        />
        {scope}
      </div>
      {lead}
      <div
        className='min-w-0 overflow-x-auto py-2 font-mono code-size'
        data-code-scroll
        onScroll={(event) => {
          onCodeScroll?.(event.currentTarget.scrollLeft)
        }}
      >
        <div
          className='grid w-max min-w-full'
          data-gone-file={isGone(file.rows) ? '' : undefined}
          data-new-file={file.isNew ? '' : undefined}
          data-review-rows
          ref={rowsRef}
        >
          <RunContext value={onToggleRun ?? null}>
            <FoldContext value={onOpenFold ?? null}>
              <SettledAround {...shared} rows={file.rows} settled={settled} threads={byRow.settled}>
                <DiffChunks
                  {...shared}
                  byRow={byRow.open}
                  cursorRow={cursorRow}
                  editorLinks={editorLinks}
                  isWrapped={isWrapped}
                  lineMarks={lineMarks}
                  rows={file.rows}
                  selection={selection}
                />
              </SettledAround>
            </FoldContext>
          </RunContext>
        </div>
      </div>
      <LooseThreads threads={placed.loose} {...shared} />
    </div>
  )
}

export { DiffFile }

export type { FileSelection } from './diff-row'
export type { DiffFileProps }
