import { ExternalLink, Maximize2 } from 'lucide-react'
import { useState } from 'react'

import { IconButton } from '@/components/icon-button'
import type { StoryBlock as StoryBlockData } from '@/lib/deck-schema'
import type { LiveState } from '@/lib/live-schema'

import { useOpenGallery } from './gallery'
import { toDeckSrc } from './markdown'
import { getMediaThreads, MediaComments } from './media-comments'

interface StoryBlockProps {
  deck: string
  point: string
  live: LiveState
  block: StoryBlockData
}

interface Pin {
  pinX: number
  pinY: number
}

const PERCENT = 100

const toFraction = (offset: number, size: number) => Math.min(1, Math.max(0, offset / size))

const toPin = (event: React.MouseEvent<HTMLButtonElement>): Pin => {
  const box = event.currentTarget.getBoundingClientRect()

  return {
    pinX: toFraction(event.clientX - box.left, box.width),
    pinY: toFraction(event.clientY - box.top, box.height),
  }
}

const placeAt =
  ({ pinX, pinY }: Pin) =>
  (node: HTMLSpanElement | null) => {
    node?.style.setProperty('--pin-left', `${String(pinX * PERCENT)}%`)
    node?.style.setProperty('--pin-top', `${String(pinY * PERCENT)}%`)
  }

const Marker = ({
  pin,
  label,
  isDraft = false,
}: {
  pin: Pin
  label: string
  isDraft?: boolean
}) => (
  <span
    aria-hidden
    className={
      isDraft
        ? 'pointer-events-none absolute inset-s-(--pin-left) top-(--pin-top) grid size-6 -translate-1/2 place-items-center rounded-full border-2 border-accent bg-background text-xs text-foreground'
        : 'pointer-events-none absolute inset-s-(--pin-left) top-(--pin-top) grid size-6 -translate-1/2 place-items-center rounded-full bg-accent text-xs text-white'
    }
    ref={placeAt(pin)}
  >
    {label}
  </span>
)

const StoryBlock = ({ deck, point, live, block }: StoryBlockProps) => {
  const [pin, setPin] = useState<Pin | null>(null)
  const openGallery = useOpenGallery()
  const src = toDeckSrc(deck, block.image)

  const pins = getMediaThreads(live.comments, block.image).flatMap((thread, index) =>
    typeof thread.root.pinX === 'number' && typeof thread.root.pinY === 'number'
      ? [{ pin: { pinX: thread.root.pinX, pinY: thread.root.pinY }, label: String(index + 1) }]
      : [],
  )

  return (
    <figure className='m-0 grid grid-cols-1 gap-2 rounded-md border border-border'>
      <figcaption className='flex items-center justify-between gap-3 border-b border-border bg-wash px-3 py-2 text-xs text-muted-foreground'>
        <span className='min-w-0 truncate'>{`${block.component} · ${block.title}`}</span>
        <span className='-my-1 flex shrink-0 gap-0.5'>
          <IconButton
            label='Full size'
            onClick={() => {
              openGallery([[{ src, label: block.title }]], 0)
            }}
            size='icon-xs'
          >
            <Maximize2 />
          </IconButton>
          <IconButton
            label='Open in Storybook'
            nativeButton={false}
            render={
              <a aria-label='Open in Storybook' href={block.url} rel='noreferrer' target='_blank' />
            }
            size='icon-xs'
          >
            <ExternalLink />
          </IconButton>
        </span>
      </figcaption>
      <div className='grid place-items-center bg-shot p-3'>
        <button
          aria-label='Pin a comment on this snapshot'
          className='relative block cursor-crosshair hover-outline'
          onClick={(event) => {
            setPin(toPin(event))
          }}
          type='button'
        >
          <img
            alt={`${block.component}, ${block.title}`}
            className='block h-auto max-w-full'
            src={src}
          />
          {pins.map((entry) => (
            <Marker key={entry.label} label={entry.label} pin={entry.pin} />
          ))}
          {pin === null ? null : <Marker isDraft label='+' pin={pin} />}
        </button>
      </div>
      {block.source === undefined ? null : (
        <p className='m-0 px-3 text-xs text-subtle'>{block.source}</p>
      )}
      <div className='px-3 pb-3'>
        <MediaComments
          deck={deck}
          getAnchor={() => ({ time: null, pinX: pin?.pinX ?? null, pinY: pin?.pinY ?? null })}
          live={live}
          media={block.image}
          onPosted={() => {
            setPin(null)
          }}
          placeholder={
            pin === null
              ? 'Comment on this snapshot, or click it to pin a spot'
              : 'Comment on the pinned spot'
          }
          point={point}
        />
      </div>
    </figure>
  )
}

export { StoryBlock }
