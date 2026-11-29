import { ExternalLink, Maximize2 } from 'lucide-react'
import { useRef, useState } from 'react'

import { IconButton } from '@/components/icon-button'
import type { RenderedMedia } from '@/lib/block-types'

import { useOpenGallery } from './gallery'
import type { GalleryImage } from './gallery'
import { toDeckSrc } from './markdown'

type Shot = RenderedMedia['shots'][number]

const PAIR = 2
const MIDDLE = 50

const isPairLabel = (shots: Shot[]) =>
  shots.length === PAIR &&
  /^before/iu.test(shots[0]?.label ?? '') &&
  /^after/iu.test(shots[1]?.label ?? '')

const StoryLink = ({ url }: { url: string }) => (
  <IconButton
    label='Open in Storybook'
    nativeButton={false}
    render={<a aria-label='Open in Storybook' href={url} rel='noreferrer' target='_blank' />}
    size='icon-xs'
  >
    <ExternalLink />
  </IconButton>
)

const ShotPane = ({
  shot,
  src,
  onOpen: handleOpen,
}: {
  shot: Shot
  src: string
  onOpen: () => void
}) => (
  <div className='flex min-w-0 flex-col overflow-hidden rounded-md border border-border'>
    <div className='flex min-h-9 items-center justify-between gap-2 border-b border-border bg-wash px-3 py-1 text-xs text-muted-foreground'>
      <span>{shot.label}</span>
      {shot.story === undefined ? null : <StoryLink url={shot.story} />}
    </div>
    <div className='grid place-items-center bg-shot p-3'>
      <button className='cursor-zoom-in hover-outline' onClick={handleOpen} type='button'>
        <img alt={shot.alt} className='block h-auto max-w-full' src={src} />
      </button>
    </div>
  </div>
)

const Compare = ({
  before,
  after,
  story,
  onOpen: handleOpen,
}: {
  before: GalleryImage
  after: GalleryImage
  story: string | undefined
  onOpen: () => void
}) => {
  const frame = useRef<HTMLDivElement>(null)

  return (
    <div className='flex min-w-0 flex-col overflow-hidden rounded-md border border-border'>
      <div className='flex min-h-9 items-center justify-between gap-4 border-b border-border bg-wash px-3 py-1 text-xs text-muted-foreground'>
        <span>{before.label}</span>
        {story === undefined ? null : <StoryLink url={story} />}
        <span>{after.label}</span>
      </div>
      <div className='grid place-items-center bg-shot p-3'>
        <div className='group/compare relative grid w-fit' ref={frame}>
          <img
            alt={before.label}
            className='col-start-1 row-start-1 block h-auto max-w-full'
            src={before.src}
          />
          <img
            alt={after.label}
            className='col-start-1 row-start-1 block h-auto max-w-full compare-after'
            src={after.src}
          />
          <span
            aria-hidden
            className='pointer-events-none absolute inset-y-0 compare-divider w-0.5 bg-accent group-hover/compare:w-1'
          />
          <input
            aria-label='Drag to compare before and after'
            className='absolute inset-0 m-0 size-full cursor-ew-resize opacity-0'
            defaultValue={MIDDLE}
            max={100}
            min={0}
            onInput={(event) =>
              frame.current?.style.setProperty('--split', `${event.currentTarget.value}%`)
            }
            type='range'
          />
        </div>
      </div>
      <div className='flex items-center justify-between border-t border-border px-3 py-1 text-xs text-muted-foreground'>
        <span>Before</span>
        <IconButton label='Full size' onClick={handleOpen} size='icon-xs'>
          <Maximize2 />
        </IconButton>
        <span>After</span>
      </div>
    </div>
  )
}

const useSameSize = () => {
  const [sizes, setSizes] = useState<Record<number, string>>({})

  const onLoad = (index: number) => (event: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = event.currentTarget

    setSizes((previous) => ({
      ...previous,
      [index]: `${String(naturalWidth)}x${String(naturalHeight)}`,
    }))
  }

  return { isSame: sizes[0] !== undefined && sizes[0] === sizes[1], onLoad }
}

const MediaBlock = ({ deck, block }: { deck: string; block: RenderedMedia }) => {
  const openGallery = useOpenGallery()
  const images = block.shots.map((shot) => ({ src: toDeckSrc(deck, shot.src), label: shot.label }))
  const { isSame, onLoad } = useSameSize()
  const [before, after] = images
  const isPair = isPairLabel(block.shots)

  return (
    <figure className='m-0 grid grid-cols-1 gap-2'>
      {block.title === undefined ? null : (
        <figcaption className='text-sm text-muted-foreground'>{block.title}</figcaption>
      )}
      {isPair && isSame && before && after ? (
        <Compare
          after={after}
          before={before}
          onOpen={() => {
            openGallery([images], 0)
          }}
          story={block.shots.find((shot) => shot.story !== undefined)?.story}
        />
      ) : (
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
          {block.shots.map((shot, index) => (
            <ShotPane
              key={shot.src}
              onOpen={() => {
                openGallery(
                  images.map((image) => [image]),
                  index,
                )
              }}
              shot={shot}
              src={images[index]?.src ?? ''}
            />
          ))}
        </div>
      )}
      {isPair ? (
        <span className='hidden'>
          {images.map((image, index) => (
            <img alt='' key={image.src} onLoad={onLoad(index)} src={image.src} />
          ))}
        </span>
      ) : null}
    </figure>
  )
}

export { MediaBlock }
