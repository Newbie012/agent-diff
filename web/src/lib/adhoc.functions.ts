import { createServerFn } from '@tanstack/react-start'
import * as v from 'valibot'

import { resolveAdhocReview } from '@/lib/adhoc-review.server'
import { keptTargetOutline, openTargetOutline } from '@/lib/review-target.server'

const adhocLinkSchema = v.object({
  repo: v.optional(v.string()),
  worktree: v.optional(v.string()),
  branch: v.optional(v.string()),
  base: v.optional(v.string()),
})

/** How long a link's answer stands: a page that loads it again in this time gets the same one. */
const RESOLVED_MS = 30_000

const resolved = new Map<string, { at: number; link: ReturnType<typeof resolveAdhocReview> }>()

/**
 * Which review a link names, resolved once per link for a while: resolving runs git, and starting
 * the outline read each time read the review again for every load of the same page.
 */
const resolveOnce = (data: v.InferOutput<typeof adhocLinkSchema>) => {
  const key = JSON.stringify([data.repo, data.worktree, data.branch, data.base])
  const known = resolved.get(key)

  if (known !== undefined && Date.now() - known.at < RESOLVED_MS) {
    return { ok: true as const, ...known.link, outline: keptTargetOutline(known.link) }
  }

  const link = resolveAdhocReview(data)

  resolved.set(key, { at: Date.now(), link })

  return { ok: true as const, ...link, outline: openTargetOutline(link) }
}

const resolveAdhocLink = createServerFn({ method: 'GET' })
  .validator(adhocLinkSchema)
  .handler(({ data }) => {
    try {
      return resolveOnce(data)
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : String(error) }
    }
  })

export { adhocLinkSchema, resolveAdhocLink }
