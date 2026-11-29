import { useParams } from '@tanstack/react-router'

import { ScrollArea } from '@/components/ui/scroll-area'
import { useOpenGroups } from '@/hooks/use-open-groups'
import { GROUPS } from '@/lib/deck-status'
import type { LiveState } from '@/lib/live-schema'
import type { DeckSummary } from '@/lib/view-types'

import { QueueGroup } from './queue-group'
import { closeQueuePreview, QueuePreview } from './queue-preview'
import { QueueSearch, useQueueSearch } from './queue-search'
import { useQueueRows } from './use-queue-rows'

interface QueueProps {
  live: LiveState
  summary: DeckSummary
}

const STUCK_SLACK = 1

const getStuckBottom = (viewport: HTMLDivElement) => {
  const { top } = viewport.getBoundingClientRect()

  return [...viewport.querySelectorAll<HTMLElement>('[data-sticky]')].reduce((bottom, heading) => {
    const box = heading.getBoundingClientRect()
    const offset = Number(getComputedStyle(heading).top.replace('px', '')) || 0

    if (box.top - top > offset + STUCK_SLACK) {
      return bottom
    }

    return Math.max(bottom, box.bottom - top)
  }, 0)
}

const markQueueFades = (viewport: HTMLDivElement | null) => {
  if (viewport === null) {
    return
  }

  const remaining = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight

  viewport.style.setProperty('--fade-start', `${String(getStuckBottom(viewport))}px`)
  viewport.dataset['fadeTop'] = String(viewport.scrollTop > 0)
  viewport.dataset['fadeBottom'] = String(remaining > STUCK_SLACK)
}

const Queue = ({ live, summary }: QueueProps) => {
  const { point: current } = useParams({ strict: false })
  const openGroups = useOpenGroups()
  const rows = useQueueRows({ live, summary, current })
  const { query, setQuery, isSearching, visible } = useQueueSearch(rows)

  return (
    <div className='fixed inset-y-0 inset-s-0 hidden w-70 flex-col border-e border-border xl:flex'>
      <div className='px-3 pt-3 pb-1'>
        <QueueSearch onQuery={setQuery} query={query} />
      </div>
      <div className='min-h-0 flex-1'>
        <ScrollArea
          onScroll={(event) => {
            closeQueuePreview()
            markQueueFades(event.currentTarget)
          }}
          variant='queue'
          viewportRef={markQueueFades}
        >
          <nav aria-label='Review points' className='flex flex-col px-3 pb-6'>
            {isSearching && visible.length === 0 ? (
              <p className='m-0 px-2.5 py-3 text-sm text-subtle'>No matches</p>
            ) : null}
            {GROUPS.map(([state, heading]) => {
              const group = visible.filter((row) => row.state === state)
              const task = state === 'now' && !isSearching ? live.task : ''

              if ((state === 'now' || isSearching) && group.length === 0 && task === '') {
                return null
              }

              return (
                <QueueGroup
                  current={current}
                  deck={summary.name}
                  heading={heading}
                  isOpen={isSearching || (openGroups[state] ?? true)}
                  key={state}
                  rows={group}
                  state={state}
                  task={task}
                />
              )
            })}
          </nav>
        </ScrollArea>
      </div>
      <QueuePreview />
    </div>
  )
}

export { Queue }
