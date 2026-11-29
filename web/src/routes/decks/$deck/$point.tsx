import { createFileRoute, getRouteApi, notFound } from '@tanstack/react-router'

import { useLiveState, usePointRefresh } from '@/hooks/use-live'
import { useMarkViewed } from '@/hooks/use-mark-viewed'
import { getPoint } from '@/lib/decks.functions'

import { AnswerPanel } from '../-components/answer-panel'
import { GalleryProvider } from '../-components/gallery'
import { Slide } from '../-components/slide'
import { TopBar } from '../-components/top-bar'
import { getShownOption, useDraft } from '../-components/use-draft'
import { usePointSteps } from '../-components/use-point-keys'

const deckRoute = getRouteApi('/decks/$deck')
const pointRoute = getRouteApi('/decks/$deck/$point')

const PointPage = () => {
  const view = pointRoute.useLoaderData()
  const { summary, live: initial } = deckRoute.useLoaderData()
  const live = useLiveState(summary.name, initial)

  const { index, hasNextOpen, handleStep, handleNextOpen, handleCopyLink } = usePointSteps(
    summary,
    view.id,
    live,
  )

  const { draft, handleDraft } = useDraft(view.id)
  const shown = getShownOption(view, draft, live.answers[view.id]?.choice ?? null)

  useMarkViewed(view.id, live.comments.findLast((comment) => comment.point === view.id)?.at ?? '')
  usePointRefresh(summary.name, view)

  return (
    <GalleryProvider>
      <TopBar
        hasNextOpen={hasNextOpen}
        index={index}
        live={live}
        onCopyLink={handleCopyLink}
        onNextOpen={handleNextOpen}
        onStep={handleStep}
        summary={summary}
        view={view}
      />
      <main className='px-6 pt-6 pb-20 xl:ms-70 xl:me-85'>
        <Slide deck={summary.name} key={view.id} live={live} shown={shown} view={view} />
      </main>
      <AnswerPanel
        deck={summary.name}
        draft={draft}
        key={`answer-${view.id}`}
        live={live}
        onDraft={handleDraft}
        shown={shown?.value ?? null}
        view={view}
      />
    </GalleryProvider>
  )
}

export const Route = createFileRoute('/decks/$deck/$point')({
  loader: async ({ params }) => {
    const view = await getPoint({ data: { deck: params.deck, point: params.point } })

    if (view === null) {
      throw notFound()
    }

    return view
  },
  component: PointPage,
})
