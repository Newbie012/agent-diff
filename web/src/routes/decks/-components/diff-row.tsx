import type { ComponentProps, ReactNode } from 'react'

import type { LiveState } from '@/lib/live-schema'
import { getCommentKey } from '@/lib/threads'
import type { PickedRows, PlacedThread } from '@/lib/threads'
import { cn } from '@/lib/utils'
import type { RenderedRow } from '@/lib/view-types'

import { FoldRow, RunFoldRow } from './diff-fold'
import { Gutter } from './diff-gutter'
import { NewComment } from './new-comment'
import { RoomPanel } from './room'
import { LineThread } from './thread-card'
import type { SettledHere, ThreadActions } from './thread-card'

interface FileSelection {
  selected: readonly [number, number] | null
  composerAt: number | null
  handleStart: (row: number) => void
  handleMove: (row: number) => void
  handlePost: (body: string) => Promise<void>
  handleCancel: () => void
  handleMark?: (from: number, to: number) => void
  handleCompose?: (from: number, to: number) => void
  /** The picked lines and the file, which a phone's comment card names. */
  lines?: PickedRows | null
  path?: string
}

const setHtml = (html: string) => (node: HTMLSpanElement | null) => {
  if (node && node.innerHTML !== html) {
    node.innerHTML = html
  }
}

const isInRange = (selected: readonly [number, number] | null, index: number) =>
  selected !== null && index >= Math.min(...selected) && index <= Math.max(...selected)

const LineRow = ({
  row,
  index,
  selection,
  children,
  isCursor = false,
  isWrapped = false,
  isLeadTaken = false,
}: {
  row: RenderedRow
  index: number
  selection: FileSelection
  children: ReactNode
  isCursor?: boolean
  isWrapped?: boolean
  /** The gutter's lead holds a mark that opens settled threads, so the comment button steps past it. */
  isLeadTaken?: boolean
}) => {
  const isSelected = isInRange(selection.selected, index)

  return (
    <div
      className={cn('group/row diff-row', isCursor && 'review-cursor')}
      data-op={row.op}
      data-quiet={row.quiet === undefined ? undefined : true}
      data-review-row={index}
      data-selected={isSelected}
      onMouseEnter={() => {
        selection.handleMove(index)
      }}
    >
      <button
        aria-label='Comment on this line. Drag to select a range.'
        className={cn(
          'sticky z-2 col-start-1 row-start-1 -me-5 size-5 self-center rounded-sm bg-accent text-sm/5 font-semibold text-accent-foreground opacity-0 transition duration-150 ease-out group-hover/row:opacity-100 hover:scale-110 focus-visible:opacity-100 max-md:hidden',
          isLeadTaken ? 'inset-s-6' : 'inset-s-0.5',
          isSelected && 'opacity-100',
        )}
        onMouseDown={(event) => {
          event.preventDefault()
          selection.handleStart(index)
        }}
        type='button'
      >
        +
      </button>
      {children}
      <span
        className={cn('pe-4 pre-tab', isWrapped ? 'whitespace-pre-wrap' : 'whitespace-pre')}
        dangerouslySetInnerHTML={{ __html: row.html }}
        data-code
      />
    </div>
  )
}

const DiffRow = ({
  row,
  index,
  selection,
  isCursor,
  isWrapped,
  editorHref,
  mark,
}: {
  row: RenderedRow
  index: number
  selection: FileSelection
  isCursor: boolean
  isWrapped: boolean
  editorHref: string | null
  mark: ComponentProps<typeof Gutter>['mark']
}) => {
  if (row.op === 'gap' && row.fold !== undefined) {
    return <FoldRow fold={row.fold} index={index} isCursor={isCursor} />
  }

  if (row.others !== undefined) {
    return <RunFoldRow index={index} isCursor={isCursor} row={{ ...row, others: row.others }} />
  }

  if (row.op === 'gap') {
    return (
      <div aria-hidden className='border-y border-border bg-wash px-3 py-0.5 text-subtle'>
        ⋯
      </div>
    )
  }

  return (
    <LineRow
      index={index}
      isCursor={isCursor}
      isLeadTaken={mark?.stand === 'settled'}
      isWrapped={isWrapped}
      row={row}
      selection={selection}
    >
      <Gutter editorHref={editorHref} index={index} mark={mark} row={row} />
    </LineRow>
  )
}

/** The diff cursor's line in the new file sits inside the thread's lines. */
const isOnThread = (line: number | null | undefined, thread: PlacedThread) =>
  typeof line === 'number' &&
  thread.root.start !== null &&
  thread.root.end !== null &&
  line >= thread.root.start &&
  line <= thread.root.end

const Threads = ({
  threads,
  cursorLine,
  ...rest
}: {
  threads: PlacedThread[]
  cursorLine?: number | null | undefined
  settledHere?: SettledHere | null
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}) =>
  threads.map((thread) => (
    <LineThread
      isCurrent={isOnThread(cursorLine, thread)}
      key={getCommentKey(thread.root)}
      thread={thread}
      {...rest}
    />
  ))

const RowThreads = ({
  index,
  selection,
  threads,
  hasRoom = true,
  ...rest
}: {
  index: number
  selection: FileSelection
  threads: PlacedThread[]
  hasRoom?: boolean
  cursorLine?: number | null | undefined
  settledHere?: SettledHere | null
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}) => (
  <>
    {hasRoom ? (
      <RoomPanel isOpen={selection.composerAt === index}>
        {selection.composerAt === index ? (
          <NewComment deck={rest.deck} selection={selection} />
        ) : null}
      </RoomPanel>
    ) : null}
    <Threads threads={threads} {...rest} />
  </>
)

const LooseThreads = ({
  threads,
  ...rest
}: {
  threads: PlacedThread[]
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}) =>
  threads.length > 0 ? (
    <div className='py-1'>
      <p className='mx-3 mt-2 text-xs text-subtle'>
        Comments on lines this version no longer shows
      </p>
      <Threads threads={threads} {...rest} />
    </div>
  ) : null

export { DiffRow, LineRow, LooseThreads, RowThreads, setHtml }
export type { FileSelection }
