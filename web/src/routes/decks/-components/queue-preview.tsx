import { useRef } from 'react'

import {
  createPreviewCardHandle,
  PreviewCard,
  PreviewCardContent,
} from '@/components/ui/preview-card'
import { useNow } from '@/hooks/use-now'
import { getRelativeTime } from '@/lib/relative-time'

import type { Row } from './queue-group'

type QueuePreviewPayload = Row

const OPEN_DELAY = 400
const CLOSE_DELAY = 80

const queuePreview = createPreviewCardHandle<QueuePreviewPayload>()

const closeQueuePreview = () => {
  queuePreview.close()
}

const hasMoreToShow = (trigger: Element | undefined) => {
  if (!(trigger instanceof HTMLElement)) {
    return false
  }

  const title = trigger.querySelector<HTMLElement>('.marquee')

  return title?.dataset['overflow'] === 'true' || trigger.dataset['message'] === 'true'
}

const LastMessage = ({ last }: { last: NonNullable<Row['last']> }) => {
  const now = useNow()

  return (
    <div className='flex flex-col gap-1 border-t border-border pt-2 text-xs'>
      <div className='flex items-center gap-2 text-subtle'>
        <span>{last.author === 'claude' ? 'Agent' : 'You'}</span>
        <span className='ms-auto tabular-nums'>
          {now === 0 ? '' : getRelativeTime(last.at, now)}
        </span>
      </div>
      <p className='m-0 line-clamp-2 text-sm/5 wrap-anywhere text-muted-foreground'>{last.body}</p>
    </div>
  )
}

const PreviewBody = ({ point, last }: QueuePreviewPayload) => (
  <div className='flex flex-col gap-2'>
    <p className='m-0 text-base/6 font-medium text-foreground'>{point.title}</p>
    {last === null ? null : <LastMessage last={last} />}
  </div>
)

const QueuePreview = () => {
  const shown = useRef<QueuePreviewPayload | undefined>(undefined)

  return (
    <PreviewCard
      handle={queuePreview}
      onOpenChange={(open, details) => {
        if (open && !hasMoreToShow(details.trigger)) {
          details.cancel()
          closeQueuePreview()
        }
      }}
    >
      {({ payload }) => {
        shown.current = payload ?? shown.current

        return shown.current === undefined ? null : (
          <PreviewCardContent>
            <PreviewBody {...shown.current} />
          </PreviewCardContent>
        )
      }}
    </PreviewCard>
  )
}

export { CLOSE_DELAY, closeQueuePreview, OPEN_DELAY, QueuePreview, queuePreview }
export type { QueuePreviewPayload }
