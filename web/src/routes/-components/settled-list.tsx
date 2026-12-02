import { createContext, use, useState } from 'react'
import type { ReactNode } from 'react'

import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Popover, PopoverContent } from '@/components/ui/popover'
import { useIsPhone } from '@/hooks/use-is-phone'
import type { LiveState } from '@/lib/review-schema'
import type { PlacedThread } from '@/lib/threads'
import type { RenderedRow } from '@/lib/view-types'

import type { ThreadActions } from './line-thread'
import { Listed, Opened, POPOVER, SHEET } from './settled-parts'
import type { Frame } from './settled-parts'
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
  live: LiveState
  actions: ThreadActions
}

/** What the list shows: the line's threads, or the one picked from them. */
const Content = ({ props, frame }: { props: SettledListProps; frame: Frame }) => {
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked = props.threads.find((thread) => thread.root.id === pickedId)
  const { live, actions } = props

  // A single settled thread has nothing to pick between, so it opens at once.
  const shown = picked ?? (props.threads.length === 1 ? props.threads[0] : undefined)

  return shown === undefined ? (
    <Listed
      line={props.line?.new ?? props.line?.old ?? null}
      onPick={(thread) => {
        setPickedId(thread.root.id)
      }}
      frame={frame}
      threads={props.threads}
    />
  ) : (
    <Opened
      actions={actions}
      live={live}
      onBack={() => {
        if (props.threads.length === 1) {
          props.onClose()
        }

        setPickedId(null)
      }}
      frame={frame}
      thread={shown}
    />
  )
}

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
          <Content frame={SHEET} key={key} props={props} />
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
          <Content frame={POPOVER} key={key} props={props} />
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
  live: LiveState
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
