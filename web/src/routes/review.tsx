import { createFileRoute } from '@tanstack/react-router'

import { ADHOC_DECK } from '@/lib/adhoc-review'
import { adhocLinkSchema, resolveAdhocLink } from '@/lib/adhoc.functions'
import type { LiveState } from '@/lib/live-schema'
import type { PointView } from '@/lib/view-types'

import { ReviewBlock } from './decks/-components/review-block'

const NO_LIVE: LiveState = {
  comments: [],
  answers: {},
  statuses: {},
  task: '',
  seen: [],
  revisions: {},
  stamp: '',
}

function toView(point: string, branch: string): PointView {
  return {
    id: point,
    stamp: '',
    num: '',
    title: branch,
    section: '',
    sectionTitle: '',
    prose: '',
    options: [],
    notePlaceholder: undefined,
    blocks: [],
  }
}

export const Route = createFileRoute('/review')({
  validateSearch: adhocLinkSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => resolveAdhocLink({ data: deps }),
  // A link names one review: it resolves once, and a reload of the router never resolves it again.
  staleTime: Number.POSITIVE_INFINITY,
  shouldReload: false,
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData?.ok === true ? `Review of ${loaderData.branch}` : 'Review' }],
  }),
  component: AdhocReview,
})

function AdhocReview() {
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
      <ReviewBlock
        blockIndex={0}
        deck={ADHOC_DECK}
        isFullPage
        key={`${link.point}|${link.branch}`}
        live={NO_LIVE}
        stub={{ kind: 'review', title: undefined, branch: link.branch, outline: link.outline }}
        view={toView(link.point, link.branch)}
      />
    </main>
  )
}
