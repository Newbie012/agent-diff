import { createFileRoute } from '@tanstack/react-router'

import { resolveReviewLink, reviewLinkSchema } from '@/lib/review-link.functions'

import { ReviewPage } from '../-components/review-page'

export const Route = createFileRoute('/review/')({
  validateSearch: reviewLinkSchema,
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
      <main className='mx-auto flex max-w-2xl flex-col gap-2 px-4 py-12'>
        <h1 className='text-lg font-semibold'>This review cannot open</h1>
        <p className='text-sm text-muted-foreground'>{link.error}</p>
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
