import { useRef } from 'react'
import type { RefObject } from 'react'

import type { LiveState } from '@/lib/live-schema'
import type { RenderedRecording } from '@/lib/view-types'

import { toDeckSrc } from './markdown'
import { MediaComments } from './media-comments'
import { TestSource } from './test-source'

interface RecordingBlockProps {
  deck: string
  point: string
  live: LiveState
  block: RenderedRecording
}

const PRECISION = 10

const playFrom = async (element: HTMLVideoElement, time: number) => {
  element.currentTime = time

  try {
    await element.play()
  } catch {
    element.pause()
  }
}

interface RecordingCommentsProps {
  deck: string
  point: string
  live: LiveState
  media: string
  video: RefObject<HTMLVideoElement | null>
}

const RecordingComments = ({ deck, point, live, media, video }: RecordingCommentsProps) => (
  <MediaComments
    deck={deck}
    getAnchor={() => ({
      time: Math.round((video.current?.currentTime ?? 0) * PRECISION) / PRECISION,
      pinX: null,
      pinY: null,
    })}
    live={live}
    media={media}
    onSelect={(root) => {
      if (video.current && typeof root.time === 'number') {
        void playFrom(video.current, root.time)
      }
    }}
    placeholder='Pause where something looks off, then comment on that moment'
    point={point}
  />
)

const RecordingBlock = ({ deck, point, live, block }: RecordingBlockProps) => {
  const video = useRef<HTMLVideoElement>(null)

  return (
    <figure className='m-0 grid grid-cols-1 gap-2 rounded-md border border-border'>
      <figcaption className='grid gap-0.5 border-b border-border bg-wash px-3 py-2'>
        <span className='text-sm text-foreground'>{block.title}</span>
        <span className='font-mono text-xs text-muted-foreground'>{`${block.spec} · ${block.pr}`}</span>
      </figcaption>
      <div className='grid place-items-center bg-black'>
        <video
          className='block h-auto video-height w-full'
          controls
          poster={block.poster === undefined ? undefined : toDeckSrc(deck, block.poster)}
          preload='metadata'
          ref={video}
          src={toDeckSrc(deck, block.video)}
        >
          <track kind='captions' />
        </video>
      </div>
      {block.source === null ? null : (
        <TestSource deck={deck} live={live} point={point} source={block.source} />
      )}
      <div className='px-3 pb-3'>
        <RecordingComments
          deck={deck}
          live={live}
          media={block.video}
          point={point}
          video={video}
        />
      </div>
    </figure>
  )
}

export { RecordingBlock, RecordingComments }
