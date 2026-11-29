import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useReviewExtras } from '@/hooks/use-review-extras'
import { useAnsweredLayers, useReviewOutline } from '@/hooks/use-review-outline'
import { useShownFiles } from '@/hooks/use-since-files'
import { nameThreadLayers } from '@/lib/adiff-answers'
import type { LiveState } from '@/lib/live-schema'
import { getLayerAt } from '@/lib/review-tree'
import { cn } from '@/lib/utils'
import type { PointView, RenderedReview, ReviewOutline, ReviewStub } from '@/lib/view-types'

import { ReviewPane } from './review-pane'
import { useKeptReview } from './use-kept-review'

interface ReviewBlockProps {
  deck: string
  view: PointView
  live: LiveState
  stub: ReviewStub
  blockIndex: number
  isFullPage?: boolean
}

interface LoadedProps extends ReviewBlockProps {
  outline: ReviewOutline
  refresh: (isWhole?: boolean) => Promise<void>
  extras: ReturnType<typeof useReviewExtras>
}

const ReviewSkeleton = ({ branch, isFullPage }: { branch: string; isFullPage: boolean }) => (
  <div
    className={cn(
      'grid place-items-center rounded-md border border-border text-sm text-subtle',
      isFullPage ? 'size-full' : 'review-height',
    )}
  >
    Reading {branch}…
  </div>
)

const LoadedReview = ({
  outline,
  refresh,
  extras,
  stub,
  isFullPage = false,
  ...props
}: LoadedProps) => {
  const kept = useKeptReview(
    { deck: props.deck, point: props.view.id, blockIndex: props.blockIndex, branch: stub.branch },
    outline,
  )

  const { state, isZoomed, setState, setIsZoomed } = kept
  const answered = useAnsweredLayers(outline)

  const shown = useShownFiles(
    { deck: props.deck, point: props.view.id, branch: stub.branch },
    {
      outline,
      selected: state.selected,
      layer: state.isLayered ? getLayerAt(state.cursor) : null,
    },
  )

  const block: RenderedReview = {
    ...outline,
    kind: 'review',
    title: stub.title,
    files: shown.files,
    layers: answered.layers,
    tickets: answered.tickets,
    threads: nameThreadLayers(outline.threads, answered.layers),
  }

  const pane = {
    ...props,
    block,
    state,
    setState,
    refresh,
    onLayers: answered.handleLayers,
    extras: extras.extras,
    isFileLoaded: shown.isFileLoaded,
    sinceView: shown.sinceView,
    onToggleZoom: () => {
      setIsZoomed(!isZoomed)
    },
    onScroll: kept.handleScroll,
    onDiffShown: kept.handleDiffShown,
  }

  if (isFullPage) {
    return <ReviewPane {...pane} isZoomed onToggleZoom={undefined} />
  }

  return (
    <>
      {isZoomed ? (
        <div className='grid review-height place-items-center rounded-md border border-dashed border-border text-sm text-subtle'>
          Zoomed in · Esc to close
        </div>
      ) : (
        <ReviewPane {...pane} isZoomed={false} />
      )}
      <Dialog onOpenChange={setIsZoomed} open={isZoomed}>
        <DialogContent data-review-zoom initialFocus={false}>
          <DialogTitle>Review of {stub.branch}</DialogTitle>
          <ReviewPane {...pane} isZoomed />
        </DialogContent>
      </Dialog>
    </>
  )
}

const ReviewBlock = (props: ReviewBlockProps) => {
  const { stub } = props

  const extras = useReviewExtras({ deck: props.deck, point: props.view.id, branch: stub.branch })

  // Drafts and remarks are what adiff's watch calls `other`, so only that word reads them again.
  const { outline, refresh } = useReviewOutline(
    { deck: props.deck, point: props.view.id, branch: stub.branch, kept: stub.outline },
    (what) => (what.includes('other') ? extras.refresh() : Promise.resolve()),
  )

  return (
    <div
      className={cn('grid grid-cols-1 gap-3', props.isFullPage === true && 'h-full grid-rows-1')}
    >
      {stub.title === undefined ? null : (
        <p className='m-0 text-sm text-muted-foreground'>{stub.title}</p>
      )}
      {outline === null ? (
        <ReviewSkeleton branch={stub.branch} isFullPage={props.isFullPage === true} />
      ) : (
        <LoadedReview {...props} extras={extras} outline={outline} refresh={refresh} />
      )}
    </div>
  )
}

export { ReviewBlock }
