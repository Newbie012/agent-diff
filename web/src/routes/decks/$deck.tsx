import { createFileRoute, Outlet } from '@tanstack/react-router'

import { useLive } from '@/hooks/use-live'
import { getDeck } from '@/lib/decks.functions'

import { Queue } from './-components/queue'

export const Route = createFileRoute('/decks/$deck')({
  loader: ({ params }) => getDeck({ data: { deck: params.deck } }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.summary.title ?? 'Review deck' }] }),
  component: DeckLayout,
})

function DeckLayout() {
  const { summary, live: initial } = Route.useLoaderData()
  const live = useLive(summary.name, initial)

  return (
    <div className='min-h-dvh safe-page'>
      <Queue live={live} summary={summary} />
      <Outlet />
    </div>
  )
}
