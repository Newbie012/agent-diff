import type { RenderedReview, RenderedReviewFile } from '@/lib/view-types'

interface ReviewImageProps {
  deck: string
  point: string
  block: RenderedReview
  file: RenderedReviewFile
}

const SIDES = [
  { side: 'old', label: 'Before' },
  { side: 'new', label: 'After' },
] as const

const toUrl = (props: ReviewImageProps, side: 'old' | 'new') => {
  const query = new URLSearchParams({
    point: props.point,
    branch: props.block.branch,
    side,
    file: side === 'old' ? props.file.previousPath : props.file.path,
    sha: side === 'old' ? props.block.base.sha : props.block.head.sha,
  })

  return `/decks/${encodeURIComponent(props.deck)}/review-image?${query.toString()}`
}

const ReviewImage = (props: ReviewImageProps) => {
  const { image } = props.file

  if (image === null) {
    return null
  }

  const shown = SIDES.filter(({ side }) => image[side])

  return (
    <div className='mb-3 grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2'>
      {shown.map(({ side, label }) => (
        <figure className='m-0 grid content-start gap-1.5' key={side}>
          <figcaption className='text-xs text-subtle'>{label}</figcaption>
          <img
            alt={`${props.file.path}, ${label.toLowerCase()}`}
            className='max-h-80 max-w-full justify-self-start rounded-sm bg-shot object-contain'
            src={toUrl(props, side)}
          />
        </figure>
      ))}
    </div>
  )
}

export { ReviewImage }
