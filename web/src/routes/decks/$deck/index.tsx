import { createFileRoute, notFound, redirect } from '@tanstack/react-router'

import { getDeck } from '@/lib/decks.functions'

export const Route = createFileRoute('/decks/$deck/')({
  loader: async ({ params }) => {
    const { summary } = await getDeck({ data: { deck: params.deck } })
    const [first] = summary.points

    if (!first) {
      throw notFound()
    }

    throw redirect({ to: '/decks/$deck/$point', params: { deck: params.deck, point: first.id } })
  },
})
