import { createServerFn } from '@tanstack/react-start'

import { markReviewed } from '@/lib/adiff.server'
import { getLayerFile, getLayerFiles } from '@/lib/layer-rows.server'
import { readReviewCommits } from '@/lib/review-commits.server'
import { findReviewAddress } from '@/lib/review-link.server'
import { getReviewFile, getSinceFile } from '@/lib/review-rows.server'
import {
  reviewCommitsSchema,
  reviewFileSchema,
  reviewLayerFileSchema,
  reviewLayerSchema,
  reviewMarkSchema,
  reviewOutlineSchema,
  reviewSinceSchema,
} from '@/lib/review-schema'
import { getTargetOutline } from '@/lib/review-target.server'

export const markReviewFile = createServerFn({ method: 'POST' })
  .validator(reviewMarkSchema)
  .handler(async ({ data }) => {
    const told = await markReviewed(findReviewAddress(data), data)

    return { ok: true, told }
  })

export const loadReviewOutline = createServerFn({ method: 'GET' })
  .validator(reviewOutlineSchema)
  .handler(({ data }) => getTargetOutline(data, data))

/** The branch head and the merge base as git has them now, each from one git that never blocks. */
export const loadReviewCommits = createServerFn({ method: 'GET' })
  .validator(reviewCommitsSchema)
  .handler(({ data }) => readReviewCommits(findReviewAddress(data), data.base))

export const loadReviewFile = createServerFn({ method: 'GET' })
  .validator(reviewFileSchema)
  .handler(({ data }) => getReviewFile(findReviewAddress(data), data))

export const loadSinceFile = createServerFn({ method: 'GET' })
  .validator(reviewSinceSchema)
  .handler(({ data }) => getSinceFile(findReviewAddress(data), data))

/** A stacked layer's own files, read from its diff (`patch show --layer`), without rows. */
export const loadLayerFiles = createServerFn({ method: 'GET' })
  .validator(reviewLayerSchema)
  .handler(({ data }) => getLayerFiles(findReviewAddress(data), data))

/** One file of a stacked layer's own diff, with its rows. */
export const loadLayerFile = createServerFn({ method: 'GET' })
  .validator(reviewLayerFileSchema)
  .handler(({ data }) => getLayerFile(findReviewAddress(data), data))
