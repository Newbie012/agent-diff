import { useReviewExtras } from '@/hooks/use-review-extras'
import { useAnsweredLayers, useReviewOutline } from '@/hooks/use-review-outline'
import { useShownFiles } from '@/hooks/use-since-files'
import { getLayerAt } from '@/lib/review-tree'
import type { RenderedReview, ReviewOutline } from '@/lib/view-types'

import { ReviewPane } from './review-pane'
import { useKeptReview } from './use-kept-review'
import { usePhoneSteps } from './use-phone-steps'

interface ReviewPageProps {
  place: string
  branch: string
  /** The outline the server already held, so a warm review draws with the page. */
  kept: ReviewOutline | null
}

interface LoadedProps extends ReviewPageProps {
  outline: ReviewOutline
  refresh: (isWhole?: boolean) => Promise<void>
  extras: ReturnType<typeof useReviewExtras>
}

const ReviewSkeleton = ({ branch }: { branch: string }) => (
  <div className='grid size-full place-items-center rounded-md border border-border text-sm text-subtle'>
    Reading {branch}…
  </div>
)

const LoadedReview = ({ outline, refresh, extras, ...props }: LoadedProps) => {
  const kept = useKeptReview({ place: props.place, branch: props.branch }, outline)

  const { state } = kept
  const steps = usePhoneSteps(state, kept.setState)
  const answered = useAnsweredLayers(outline)

  const shown = useShownFiles(
    { place: props.place, branch: props.branch },
    {
      outline,
      selected: state.selected,
      layer: state.isLayered ? getLayerAt(state.cursor) : null,
    },
  )

  const block: RenderedReview = {
    ...outline,
    files: shown.files,
    layers: answered.layers,
    tickets: answered.tickets,
    threads: answered.threads,
  }

  const pane = {
    ...props,
    block,
    state,
    setState: steps.setState,
    steps: { turn: steps.turn, entry: steps.entry },
    refresh,
    onLayers: answered.handleLayers,
    extras: extras.extras,
    isFileLoaded: shown.isFileLoaded,
    sinceView: shown.sinceView,
    onScroll: kept.handleScroll,
    onDiffShown: kept.handleDiffShown,
  }

  return <ReviewPane {...pane} />
}

const ReviewPage = (props: ReviewPageProps) => {
  const extras = useReviewExtras({ place: props.place, branch: props.branch })

  // Drafts and remarks are what adiff's watch calls `other`, so only that word reads them again.
  const { outline, refresh } = useReviewOutline(
    { place: props.place, branch: props.branch, kept: props.kept },
    (what) => (what.includes('other') ? extras.refresh() : Promise.resolve()),
  )

  return (
    <div className='grid h-full grid-cols-1 grid-rows-1 gap-3'>
      {outline === null ? (
        <ReviewSkeleton branch={props.branch} />
      ) : (
        <LoadedReview {...props} extras={extras} outline={outline} refresh={refresh} />
      )}
    </div>
  )
}

export { ReviewPage }
