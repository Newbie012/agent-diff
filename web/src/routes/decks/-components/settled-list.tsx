import { ChevronLeft, ChevronRight } from 'lucide-react'
import { createContext, use, useState } from 'react'
import type { ReactNode } from 'react'

import { Dialog, DialogBody, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTitle } from '@/components/ui/popover'
import { useIsPhone } from '@/hooks/use-is-phone'
import type { LiveState } from '@/lib/live-schema'
import { getCommentKey } from '@/lib/threads'
import type { PlacedThread } from '@/lib/threads'
import type { RenderedRow } from '@/lib/view-types'

import { ThreadBody } from './line-thread'
import type { ThreadActions } from './line-thread'
import { SettledCheck } from './thread-head'
import type { SettledHere } from './thread-head'

/** Opens the list of a row's settled threads; null where the diff draws settled threads in place. */
const SettledContext = createContext<((row: number) => void) | null>(null)

/** An open thread's line that settled threads share: its card says so and opens them. */
const useSettledHere = (lineMarks: ReadonlyMap<number, { settled: number }>) => {
  const open = use(SettledContext)

  return (row: number): SettledHere | null => {
    const count = lineMarks.get(row)?.settled ?? 0

    return count === 0 || open === null
      ? null
      : {
          count,
          handleOpen: () => {
            open(row)
          },
        }
  }
}

interface SettledListProps {
  /** The row whose settled threads are open, else null. */
  row: number | null
  line: RenderedRow | null
  threads: PlacedThread[]
  onClose: () => void
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}

const getMessages = (count: number) => `${String(count)} ${count === 1 ? 'message' : 'messages'}`

const countOf = (thread: PlacedThread) => thread.replies.length + 1

const Head = ({ children, count }: { children: ReactNode; count: number }) => (
  <div className='flex h-9 shrink-0 items-center gap-1.5 border-b border-border px-3 max-md:h-12 max-md:ps-5'>
    {children}
    <span className='flex-1' />
    <span className='shrink-0 text-xs text-subtle tabular-nums'>{getMessages(count)}</span>
  </div>
)

/** Each settled thread as one row with the start of what you said; a click opens it here. */
const Listed = ({
  threads,
  line,
  onPick,
  title,
}: {
  threads: PlacedThread[]
  line: number | null
  onPick: (thread: PlacedThread) => void
  title: (said: string) => ReactNode
}) => (
  <>
    <Head count={threads.reduce((sum, thread) => sum + countOf(thread), 0)}>
      <SettledCheck />
      {title(`${String(threads.length)} settled on line ${String(line ?? '')}`)}
    </Head>
    <div className='grid grid-cols-1 p-1'>
      {threads.map((thread) => (
        <button
          className='flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-start hover:bg-row-hover focus-visible:bg-row-hover max-md:h-14 max-md:px-4 max-md:text-base'
          key={getCommentKey(thread.root)}
          onClick={() => {
            onPick(thread)
          }}
          type='button'
        >
          <span className='min-w-0 flex-1 truncate'>{thread.root.body.split('\n')[0]}</span>
          <span className='shrink-0 text-xs text-subtle tabular-nums'>{countOf(thread)}</span>
          <ChevronRight aria-hidden className='size-3.5 shrink-0 text-subtle' />
        </button>
      ))}
    </div>
  </>
)

/** One settled thread, as its card shows it, with Reopen and a reply to send it back. */
const Opened = ({
  thread,
  onBack,
  title,
  ...shared
}: {
  thread: PlacedThread
  onBack: () => void
  title: (said: string) => ReactNode
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}) => (
  <>
    <Head count={countOf(thread)}>
      <button
        aria-label='Back to the settled list'
        className='-ms-1.5 grid size-6 place-items-center rounded-md text-subtle hover:bg-row-hover hover:text-foreground max-md:size-11'
        onClick={onBack}
        type='button'
      >
        <ChevronLeft aria-hidden className='size-3.5 max-md:size-5' />
      </button>
      <SettledCheck />
      {title('Settled')}
    </Head>
    <ThreadBody {...shared} thread={thread} />
  </>
)

/** What the list shows: the line's threads, or the one picked from them. */
const Content = ({
  props,
  title,
}: {
  props: SettledListProps
  title: (said: string) => ReactNode
}) => {
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked = props.threads.find((thread) => thread.root.id === pickedId)
  const { deck, live, revision, actions } = props

  // A single settled thread has nothing to pick between, so it opens at once.
  const shown = picked ?? (props.threads.length === 1 ? props.threads[0] : undefined)

  return shown === undefined ? (
    <Listed
      line={props.line?.new ?? props.line?.old ?? null}
      onPick={(thread) => {
        setPickedId(thread.root.id)
      }}
      threads={props.threads}
      title={title}
    />
  ) : (
    <Opened
      actions={actions}
      deck={deck}
      live={live}
      onBack={() => {
        if (props.threads.length === 1) {
          props.onClose()
        }

        setPickedId(null)
      }}
      revision={revision}
      thread={shown}
      title={title}
    />
  )
}

const asTitle = (said: string) => <PopoverTitle>{said}</PopoverTitle>

const asSheetTitle = (said: string) => (
  <>
    <span className='truncate text-base font-medium'>{said}</span>
    <DialogTitle>{said}</DialogTitle>
  </>
)

/**
 * A line's settled threads, which take no row in the diff: a list over the code under the line,
 * or a sheet on a phone. Escape or a click outside closes it.
 */
const SettledList = (props: SettledListProps) => {
  const isPhone = useIsPhone()
  const isOpen = props.row !== null && props.threads.length > 0
  const key = String(props.row)

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      props.onClose()
    }
  }

  if (isPhone) {
    return (
      <Dialog onOpenChange={handleOpenChange} open={isOpen}>
        <DialogContent variant='sheet'>
          <DialogBody>
            <Content key={key} props={props} title={asSheetTitle} />
          </DialogBody>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Popover onOpenChange={handleOpenChange} open={isOpen}>
      <PopoverContent
        anchor={() =>
          document.querySelector(`[data-review-diff] [data-review-row="${key}"] [data-row-lead]`)
        }
      >
        <div className='grid settled-pop overflow-y-auto'>
          <Content key={key} props={props} title={asTitle} />
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** What the review needs to leave settled threads out of the rows and open them from the gutter. */
interface SettledAside {
  /** How many settled threads the file holds, as adiff counts them. */
  count: number
  /** The row whose settled threads are open, else null. */
  openRow: number | null
  onOpen: (row: number | null) => void
}

/** The rows, able to open a line's settled threads, and the list once one is open. */
const SettledAround = ({
  settled,
  rows,
  threads,
  children,
  ...shared
}: {
  settled: SettledAside | null
  rows: readonly RenderedRow[]
  threads: ReadonlyMap<number, PlacedThread[]>
  children: ReactNode
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}) => {
  const openRow = settled?.openRow ?? null

  return (
    <SettledContext value={settled?.onOpen ?? null}>
      {children}
      {settled === null ? null : (
        <SettledList
          {...shared}
          line={openRow === null ? null : (rows[openRow] ?? null)}
          onClose={() => {
            settled.onOpen(null)
          }}
          row={openRow}
          threads={openRow === null ? [] : (threads.get(openRow) ?? [])}
        />
      )}
    </SettledContext>
  )
}

export { SettledAround, SettledContext, useSettledHere }
export type { SettledAside }
