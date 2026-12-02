import { Check, ChevronRight } from 'lucide-react'
import { useCallback, useState } from 'react'

import { useRowWindow } from '@/hooks/use-row-window'
import type { TreeRow } from '@/lib/review-tree'
import { getMarkSaid, NO_MARK } from '@/lib/thread-stand'
import type { getFileMark } from '@/lib/thread-stand'
import { cn } from '@/lib/utils'
import type { RenderedReviewFile, SinceReview } from '@/lib/view-types'

import { CutName, KindMarks, SinceMark, StatusMark } from './review-tree-marks'
import { MAX_PINS, TreePins, getPinnedPx, useTreeRowRem } from './review-tree-pins'
import { StandMark } from './stand-mark'

type CommentMark = ReturnType<typeof getFileMark>

interface TreeItemProps {
  row: TreeRow
  isCursor: boolean
  isSelected: boolean
  isCollapsed: boolean
  isReviewed: boolean
  since: SinceReview | undefined
  file: RenderedReviewFile | undefined
  threads: CommentMark
  onPick: () => void
}

interface ReviewTreeProps {
  rows: TreeRow[]
  cursor: string
  selected: string
  collapsed: ReadonlySet<string>
  files: Map<string, RenderedReviewFile>
  isReviewed: (path: string) => boolean
  getSince: (path: string) => SinceReview | undefined
  getThreads: (path: string) => CommentMark
  onPick: (row: TreeRow) => void
  /** Whether the list is on screen: a phone shows one screen at a time. */
  isShown: boolean
}

const RowMark = ({
  row,
  isCollapsed,
  isReviewed,
  since,
}: Pick<TreeItemProps, 'row' | 'isCollapsed' | 'isReviewed' | 'since'>) => (
  <span aria-hidden className='inline-flex w-3.5 shrink-0 justify-center text-subtle'>
    {row.kind === 'dir' ? (
      <ChevronRight
        className={cn('size-3 transition-transform duration-150', !isCollapsed && 'rotate-90')}
      />
    ) : null}
    {row.kind === 'file' && isReviewed ? <Check className='size-3 text-success' /> : null}
    {row.kind === 'file' && since !== undefined ? <SinceMark since={since} /> : null}
  </span>
)

const TreeItem = ({
  row,
  isCursor,
  isSelected,
  isCollapsed,
  isReviewed,
  since,
  file,
  threads,
  onPick,
}: TreeItemProps) => (
  <li>
    <button
      aria-current={isSelected ? 'true' : undefined}
      aria-label={row.kind === 'file' && isReviewed ? `${row.label}, reviewed` : undefined}
      className={cn(
        'flex h-6 w-full min-w-0 items-center gap-1.5 rounded-md py-0.5 pe-2 text-start font-mono text-xs/5 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:bg-secondary focus-visible:text-foreground max-md:h-11 max-md:text-sm',
        // A reviewed file recedes, so what is left to read stands out.
        isReviewed && (isSelected ? 'max-md:text-subtle' : 'text-subtle'),
        // Touch has no lasting selection: on a phone the diff covers the list once a file is open.
        isSelected && 'md:bg-secondary md:text-foreground',
        isCursor && 'tree-cursor transition-none',
        'review-indent',
      )}
      onClick={onPick}
      ref={(node) => {
        node?.style.setProperty('--depth', String(row.depth))
      }}
      type='button'
    >
      <RowMark isCollapsed={isCollapsed} isReviewed={isReviewed} row={row} since={since} />
      {row.key.startsWith('layer:') ? (
        <span className='min-w-0 flex-1 truncate font-sans font-medium text-muted-foreground'>
          {row.label}
        </span>
      ) : (
        <span className={cn('flex min-w-0 flex-1', row.kind === 'dir' && 'text-subtle')}>
          <CutName name={row.label} />
        </span>
      )}
      {file ? <KindMarks file={file} /> : null}
      {file ? <StatusMark file={file} /> : null}
      <StandMark said={getMarkSaid(threads)} stand={threads.stand} />
    </button>
  </li>
)

const ReviewTree = ({
  rows,
  cursor,
  selected,
  collapsed,
  files,
  isReviewed,
  getSince,
  getThreads,
  onPick,
  isShown,
}: ReviewTreeProps) => {
  const rowRem = useTreeRowRem()
  const activeIndex = rows.findIndex((row) => row.key === cursor)
  const [nav, setNav] = useState<HTMLElement | null>(null)

  const { containerRef, start, end, before, after, onScroll } = useRowWindow({
    total: rows.length,
    rowRem,
    activeKey: cursor,
    activeIndex,
    // A cursor hidden under the pinned folders scrolls to sit under the folders it is in.
    activeInset: Math.min(rows[activeIndex]?.depth ?? 0, MAX_PINS) * rowRem,
    getCovered: getPinnedPx,
    isShown,
  })

  // Stable, or React would call it with null and the node on every render, and each call sets state.
  const navRef = useCallback(
    (node: HTMLElement | null) => {
      containerRef.current = node
      setNav(node)
    },
    [containerRef],
  )

  return (
    <nav
      aria-label='Changed files'
      className='relative min-h-0 overflow-auto px-2 py-1'
      data-review-rail
      onScroll={onScroll}
      ref={navRef}
    >
      <TreePins container={nav} rowRem={rowRem} rows={rows} />
      <ul
        className='m-0 list-none p-0 pt-(--before) pb-(--after)'
        ref={(node) => {
          node?.style.setProperty('--before', before)
          node?.style.setProperty('--after', after)
        }}
      >
        {rows.slice(start, end).map((row) => (
          <TreeItem
            threads={row.kind === 'file' ? getThreads(row.path) : NO_MARK}
            file={row.kind === 'file' ? files.get(row.path) : undefined}
            isCollapsed={row.kind === 'dir' && collapsed.has(row.full)}
            isCursor={row.key === cursor}
            isReviewed={row.kind === 'file' && isReviewed(row.path)}
            since={row.kind === 'file' ? getSince(row.path) : undefined}
            isSelected={row.kind === 'file' && row.path === selected}
            key={row.key}
            onPick={() => {
              onPick(row)
            }}
            row={row}
          />
        ))}
      </ul>
    </nav>
  )
}

export { ReviewTree }
