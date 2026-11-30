import type { ReactNode } from 'react'

import { Hint } from '@/components/icon-button'
import { cn } from '@/lib/utils'
import type { RenderedFile, RenderedReviewFile, RenderedRow } from '@/lib/view-types'

import { LineCounts } from './line-counts'
import { STAND_TONES, StandGlyph } from './stand-mark'

const getShaLabel = (file: RenderedFile) =>
  file.proposed
    ? [file.oldSha ?? file.newSha, 'proposed'].filter(Boolean).join(' → ')
    : [file.oldSha, file.newSha].filter(Boolean).join(' → ')

const splitPath = (path: string) => {
  const at = path.lastIndexOf('/') + 1

  return { dir: path.slice(0, at), base: path.slice(at) }
}

interface Counts {
  added: number
  removed: number
}

/**
 * What the diff on screen adds and removes: the counts adiff gives, else counted from the rows. The sidebar keeps its width for the names.
 */
const FileCounts = ({ rows, counts }: { rows: readonly RenderedRow[]; counts: Counts | null }) => (
  <LineCounts
    added={counts?.added ?? rows.filter((row) => row.op === 'add').length}
    removed={counts?.removed ?? rows.filter((row) => row.op === 'del').length}
  />
)

/** A file's status and the path it came from, which only a review's file carries. */
type HeaderFile = RenderedFile &
  Partial<Pick<RenderedReviewFile, 'status' | 'previousPath' | 'olderRows'>>

/** A renamed or copied file names the file it came from, as git paired them. */
const MovedFrom = ({ file }: { file: HeaderFile }) =>
  file.status === 'renamed' || file.status === 'copied' ? (
    <span className='text-subtle'>{` ← ${file.previousPath ?? ''}`}</span>
  ) : null

/**
 * Rows of an older version than the review's stay on screen while the new ones are read, and the
 * header says so, so a reviewer never takes them for the branch as it is now.
 */
const OlderRows = ({ file }: { file: HeaderFile }) =>
  file.olderRows === undefined ? null : (
    <output
      className={cn(
        'shrink-0 animate-fade-in whitespace-nowrap',
        file.olderRows.isFailing ? 'text-destructive' : 'text-subtle',
      )}
      data-older-rows={file.olderRows.isFailing ? 'failing' : 'reading'}
    >
      {file.olderRows.isFailing
        ? 'The new version did not read, trying again…'
        : 'Reading the new version…'}
    </output>
  )

/** The file's settled threads, which take no row: a reader who scrolls past their marks still knows. */
const SettledCount = ({ settled }: { settled: number }) =>
  settled === 0 ? null : (
    <span className='flex shrink-0 items-center gap-1 whitespace-nowrap text-subtle tabular-nums'>
      <span className={cn('inline-grid', STAND_TONES.settled)}>
        <StandGlyph stand='settled' />
      </span>
      {`${String(settled)} settled`}
    </span>
  )

const FileHeader = ({
  file,
  actions,
  counts = null,
  settled = 0,
}: {
  file: HeaderFile
  actions: ReactNode
  counts?: Counts | null
  settled?: number
}) => {
  const { dir, base } = splitPath(file.path)

  return (
    <div
      className={cn(
        'flex items-center gap-2 border-b border-border bg-background font-mono text-xs',
        // A phone's header already names the file and its bar marks it reviewed.
        actions === null ? 'px-3 py-2' : 'h-11 ps-5 pe-3 max-md:hidden',
      )}
    >
      <Hint label={file.path}>
        <span className='min-w-0 flex-1 truncate rtl-ellipsis'>
          <bdi>
            <span className='text-subtle'>{dir}</span>
            <span className='font-medium text-foreground'>{base}</span>
            {file.isNew ? <span className='text-subtle'> (new file)</span> : null}
            <MovedFrom file={file} />
          </bdi>
        </span>
      </Hint>
      <OlderRows file={file} />
      <SettledCount settled={settled} />
      <FileCounts counts={counts} rows={file.rows} />
      {actions ?? <span className='whitespace-nowrap text-subtle'>{getShaLabel(file)}</span>}
    </div>
  )
}

export { FileHeader }
export type { Counts }
