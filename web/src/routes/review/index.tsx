import { createFileRoute, redirect } from '@tanstack/react-router'

import { isNamed, resolveReviewLink, reviewLinkSchema } from '@/lib/review-link.functions'

import { ReviewPage } from '../-components/review-page'

export const Route = createFileRoute('/review/')({
  validateSearch: reviewLinkSchema,
  // A link that names no place is no review, as `/` alone is.
  beforeLoad: ({ search }) => {
    if (!isNamed(search)) {
      throw redirect({ to: '/' })
    }
  },
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => resolveReviewLink({ data: deps }),
  // A link names one review: it resolves once, and a reload of the router never resolves it again.
  staleTime: Number.POSITIVE_INFINITY,
  shouldReload: false,
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData?.ok === true ? `Review of ${loaderData.branch}` : 'Review' }],
  }),
  component: Review,
})

function Review() {
  const link = Route.useLoaderData()

  if (!link.ok) {
    return (
      <main className='mx-auto flex max-w-2xl flex-col items-start gap-2 safe-page px-4 py-12'>
        <h1 className='text-lg font-semibold'>This review cannot open</h1>
        <p className='text-sm text-muted-foreground'>{link.error}</p>
        <p className='text-sm text-muted-foreground'>
          Ask the agent for a new link, or run <code>adiff web</code> in the worktree and open the
          address it prints.
        </p>
        <button
          className='mt-2 inline-flex h-8 press items-center rounded-md bg-foreground/9 px-3 text-ui font-medium hover:bg-foreground/14 max-md:h-11 max-md:rounded-xl max-md:px-4'
          onClick={() => {
            globalThis.location.reload()
          }}
          type='button'
        >
          Try again
        </button>
      </main>
    )
  }

  return (
    <main className='h-dvh safe-page'>
      <ReviewPage
        branch={link.branch}
        kept={link.outline}
        key={`${link.place}|${link.branch}`}
        place={link.place}
      />
    </main>
  )
}
