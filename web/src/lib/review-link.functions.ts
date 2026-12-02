import { createServerFn } from '@tanstack/react-start'
import * as v from 'valibot'

import { resolveReview } from '@/lib/review-link.server'
import { keptTargetOutline, openTargetOutline } from '@/lib/review-target.server'

const reviewLinkSchema = v.object({
  repo: v.optional(v.string()),
  worktree: v.optional(v.string()),
  branch: v.optional(v.string()),
  base: v.optional(v.string()),
})

/** A link names a review only when it names a place: `?worktree=` with no path names none. */
const isNamed = (link: v.InferOutput<typeof reviewLinkSchema>) =>
  [link.repo, link.worktree].some((dir) => dir !== undefined && dir.trim() !== '')

/** How long a link's answer stands: a page that loads it again in this time gets the same one. */
const RESOLVED_MS = 30_000

const resolved = new Map<string, { at: number; link: ReturnType<typeof resolveReview> }>()

/**
 * Which review a link names, resolved once per link for a while: resolving runs git, and starting
 * the outline read each time read the review again for every load of the same page.
 */
const resolveOnce = (data: v.InferOutput<typeof reviewLinkSchema>) => {
  const key = JSON.stringify([data.repo, data.worktree, data.branch, data.base])
  const known = resolved.get(key)

  if (known !== undefined && Date.now() - known.at < RESOLVED_MS) {
    return { ok: true as const, ...known.link, outline: keptTargetOutline(known.link) }
  }

  const link = resolveReview(data)

  resolved.set(key, { at: Date.now(), link })

  return { ok: true as const, ...link, outline: openTargetOutline(link) }
}

const resolveReviewLink = createServerFn({ method: 'GET' })
  .validator(reviewLinkSchema)
  .handler(({ data }) => {
    try {
      return resolveOnce(data)
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : String(error) }
    }
  })

export { isNamed, reviewLinkSchema, resolveReviewLink }
