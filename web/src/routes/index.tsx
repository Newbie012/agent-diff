import { createFileRoute, redirect } from '@tanstack/react-router'

import { reviewLinkSchema } from '@/lib/review-link.functions'

export const Route = createFileRoute('/')({
  validateSearch: reviewLinkSchema,
  beforeLoad: ({ search }) => {
    if (search.repo !== undefined || search.worktree !== undefined) {
      throw redirect({ to: '/review', search })
    }
  },
  component: NoReview,
})

function NoReview() {
  return (
    <main className='mx-auto flex max-w-2xl flex-col gap-2 px-4 py-12'>
      <h1 className='text-lg font-semibold'>No review named</h1>
      <p className='text-sm text-muted-foreground'>
        Run <code>adiff web</code> in a worktree and open the address it prints.
      </p>
    </main>
  )
}
