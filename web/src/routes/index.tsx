import { createFileRoute, Link, redirect } from '@tanstack/react-router'

import { adhocLinkSchema } from '@/lib/adhoc.functions'
import { getDecks } from '@/lib/decks.functions'

export const Route = createFileRoute('/')({
  validateSearch: adhocLinkSchema,
  beforeLoad: ({ search }) => {
    if (search.repo !== undefined || search.worktree !== undefined) {
      throw redirect({ to: '/review', search })
    }
  },
  loader: () => getDecks(),
  component: DeckList,
})

function DeckList() {
  const decks = Route.useLoaderData()

  return (
    <main className='mx-auto flex max-w-3xl flex-col gap-6 px-4 py-12'>
      <h1 className='text-2xl font-semibold'>Review decks</h1>

      <ul className='flex flex-col gap-1'>
        {decks.map((deck) => (
          <li key={deck.name}>
            <Link
              className='flex justify-between gap-4 rounded-lg px-3 py-2.5 transition-colors duration-150 ease-out hover:bg-secondary'
              params={{ deck: deck.name }}
              to='/decks/$deck'
            >
              <span>{deck.title}</span>
              <span className='text-muted-foreground'>{deck.points} points</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
