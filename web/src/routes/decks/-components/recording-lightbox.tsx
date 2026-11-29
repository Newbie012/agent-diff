import { useRef } from 'react'

import type { LiveState } from '@/lib/live-schema'
import { parseRecordingTitle } from '@/lib/recording-title'
import { cn } from '@/lib/utils'
import type { RenderedRecording } from '@/lib/view-types'

import { GalleryFrame } from './gallery'
import { toDeckSrc } from './markdown'
import { RecordingComments } from './recording-block'
import { SpecLink } from './spec-link'
import { TestSource } from './test-source'

interface RecordingLightboxProps {
  deck: string
  point: string
  live: LiveState
  blocks: RenderedRecording[]
  index: number
  onIndex: (index: number) => void
  onClose: () => void
}

interface RecordingPanelProps {
  deck: string
  point: string
  live: LiveState
  block: RenderedRecording
  video: React.RefObject<HTMLVideoElement | null>
}

const RecordingPanel = ({ deck, point, live, block, video }: RecordingPanelProps) => {
  const { whenLine, thenLine } = parseRecordingTitle(block.title)

  return (
    <aside
      aria-label='Recording'
      className='pointer-events-auto flex recording-panel flex-col overflow-hidden rounded-md border border-border bg-background'
    >
      <header className='flex shrink-0 items-start gap-3 bg-wash py-3 ps-4 pe-3'>
        <div className='grid min-w-0 flex-1 gap-1 wrap-anywhere'>
          {whenLine === null ? null : (
            <p className='m-0 text-xs/5 text-muted-foreground'>{whenLine}</p>
          )}
          <p className='m-0 text-sm/5 font-medium text-foreground'>{thenLine}</p>
          <p className='m-0 truncate pt-1 font-mono text-xs text-subtle'>
            {block.source === null ? `${block.spec} · ${block.pr}` : block.pr}
          </p>
        </div>
        <SpecLink block={block} />
      </header>
      <div className='min-h-0 flex-1 overflow-auto overscroll-contain'>
        {block.source === null ? null : (
          <TestSource deck={deck} live={live} point={point} source={block.source} />
        )}
        <div className={cn('px-4 py-3', block.source === null && 'border-t border-border')}>
          <RecordingComments
            deck={deck}
            live={live}
            media={block.video}
            point={point}
            video={video}
          />
        </div>
      </div>
    </aside>
  )
}

const RecordingLightbox = ({
  deck,
  point,
  live,
  blocks,
  index,
  onIndex: handleIndex,
  onClose: handleClose,
}: RecordingLightboxProps) => {
  const video = useRef<HTMLVideoElement>(null)
  const block = blocks[index]

  if (block === undefined) {
    return null
  }

  return (
    <GalleryFrame
      count={blocks.length}
      index={index}
      noun='recording'
      onClose={handleClose}
      onIndex={handleIndex}
      title={block.title}
    >
      <div className='pointer-events-none relative recording-stage'>
        <div className='pointer-events-auto grid place-items-center overflow-hidden rounded-md border border-border bg-black'>
          <video
            autoPlay
            className='block h-auto recording-fit w-full'
            controls
            data-recording-video
            key={block.video}
            muted
            playsInline
            poster={block.poster === undefined ? undefined : toDeckSrc(deck, block.poster)}
            preload='auto'
            ref={video}
            src={toDeckSrc(deck, block.video)}
          >
            <track kind='captions' />
          </video>
        </div>
        <RecordingPanel block={block} deck={deck} live={live} point={point} video={video} />
      </div>
    </GalleryFrame>
  )
}

export { RecordingLightbox }
