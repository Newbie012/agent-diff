import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { PreviewCardTrigger } from '@/components/ui/preview-card'
import type { Activity, QueueState } from '@/lib/deck-status'
import { setGroupOpen } from '@/lib/open-groups-store'
import { SECOND } from '@/lib/relative-time'
import { cn } from '@/lib/utils'
import type { PointSummary } from '@/lib/view-types'

import { CLOSE_DELAY, OPEN_DELAY, queuePreview } from './queue-preview'

interface LastMessage {
  author: 'you' | 'claude'
  body: string
  at: string
}

interface Row {
  point: PointSummary
  state: QueueState
  activity: Activity | null
  last: LastMessage | null
}

interface DomainRun {
  domain: string
  rows: Row[]
}

interface RowsProps {
  rows: Row[]
  deck: string
  current: string | undefined
}

const MARQUEE_PX_PER_SECOND = 40

const writeMarquee = (title: HTMLElement) => {
  const frame = title.parentElement

  if (!frame || frame.clientWidth === 0) {
    return
  }

  const shift = Math.max(0, title.scrollWidth - frame.clientWidth)
  const duration = Math.round((shift / MARQUEE_PX_PER_SECOND) * SECOND)

  frame.dataset['overflow'] = String(shift > 0)
  frame.style.setProperty('--marquee-shift', `${String(-shift)}px`)
  frame.style.setProperty('--marquee-duration', `${String(duration)}ms`)
}

const measureMarquee = async (title: HTMLElement | null) => {
  if (!title) {
    return
  }

  writeMarquee(title)
  await document.fonts.ready
  writeMarquee(title)
}

const remeasureRow = (event: React.SyntheticEvent<HTMLElement>) => {
  const title = event.currentTarget.querySelector<HTMLElement>('.marquee > span')

  if (title) {
    writeMarquee(title)
  }
}

const ActivityMark = ({ activity }: { activity: Activity }) => (
  <span
    aria-label={activity.title}
    className={cn(
      'shrink-0 animate-enter text-xs text-subtle',
      activity.kind === 'new' && 'text-accent',
      activity.kind === 'seen' && 'text-success',
    )}
  >
    {activity.text}
  </span>
)

const QueueItem = ({ row, deck, isCurrent }: { row: Row; deck: string; isCurrent: boolean }) => (
  <li>
    <PreviewCardTrigger
      closeDelay={CLOSE_DELAY}
      delay={OPEN_DELAY}
      handle={queuePreview}
      payload={row}
      render={
        <Link
          aria-current={isCurrent ? 'page' : undefined}
          className={cn(
            'group/row flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors duration-150 ease-out hover:bg-secondary hover:text-foreground focus-visible:bg-secondary focus-visible:text-foreground',
            isCurrent && 'bg-secondary text-foreground',
          )}
          data-message={row.last !== null}
          onFocus={remeasureRow}
          onPointerEnter={remeasureRow}
          params={{ deck, point: row.point.id }}
          to='/decks/$deck/$point'
        />
      }
    >
      <span className='marquee min-w-0 flex-1'>
        <span
          ref={(title) => {
            void measureMarquee(title)
          }}
        >
          {row.point.short}
        </span>
      </span>
      {row.activity ? <ActivityMark activity={row.activity} /> : null}
    </PreviewCardTrigger>
  </li>
)

const getRuns = (rows: Row[]) =>
  rows.reduce<DomainRun[]>((runs, row) => {
    const last = runs.at(-1)

    if (last?.domain === row.point.domain) {
      last.rows.push(row)
    } else {
      runs.push({ domain: row.point.domain, rows: [row] })
    }

    return runs
  }, [])

const CountPill = ({ count }: { count: number }) => (
  <span className='rounded-full bg-secondary px-1.5 text-xs/4 font-medium text-muted-foreground tabular-nums'>
    {count}
  </span>
)

const RowList = ({ rows, deck, current }: RowsProps) => (
  <ol className='flex flex-col gap-0.5'>
    {rows.map((row) => (
      <QueueItem deck={deck} isCurrent={row.point.id === current} key={row.point.id} row={row} />
    ))}
  </ol>
)

const DomainRuns = ({ rows, deck, current }: RowsProps) =>
  getRuns(rows).map((run) => (
    <section key={run.domain}>
      <h3
        className='sticky top-12 z-1 bg-background px-2.5 pt-3 pb-2 text-xs font-medium text-subtle'
        data-sticky
      >
        {run.domain}
      </h3>
      <RowList current={current} deck={deck} rows={run.rows} />
    </section>
  ))

interface QueueGroupProps extends RowsProps {
  heading: string
  state: QueueState
  task: string
  isOpen: boolean
}

const QueueGroup = ({ heading, rows, state, task, deck, current, isOpen }: QueueGroupProps) => (
  <Collapsible
    onOpenChange={(open) => {
      setGroupOpen(state, open)
    }}
    open={isOpen}
    render={<section />}
  >
    <h2 className='sticky top-0 z-2 bg-background pt-1' data-sticky>
      <CollapsibleTrigger>
        <ChevronRight className='size-3.5 text-subtle transition-transform group-data-panel-open/trigger:rotate-90' />
        <span className='flex-1'>{heading}</span>
        <CountPill count={rows.length + (task === '' ? 0 : 1)} />
      </CollapsibleTrigger>
    </h2>
    <CollapsibleContent>
      <div className='pb-3'>
        {task === '' ? null : (
          <p className='m-0 truncate px-2.5 py-2 text-sm text-foreground'>{task}</p>
        )}
        {state === 'yours' ? (
          <DomainRuns current={current} deck={deck} rows={rows} />
        ) : (
          <RowList current={current} deck={deck} rows={rows} />
        )}
      </div>
    </CollapsibleContent>
  </Collapsible>
)

export { QueueGroup }
export type { Row }
