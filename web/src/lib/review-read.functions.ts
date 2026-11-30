import { createServerFn } from '@tanstack/react-start'

import { markReviewed } from '@/lib/adiff.server'
import { findReviewAddress } from '@/lib/review-link.server'
import { getReviewFile, getSinceFile } from '@/lib/review-rows.server'
import {
  reviewFileSchema,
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

export const loadReviewFile = createServerFn({ method: 'GET' })
  .validator(reviewFileSchema)
  .handler(({ data }) => getReviewFile(findReviewAddress(data), data))

export const loadSinceFile = createServerFn({ method: 'GET' })
  .validator(reviewSinceSchema)
  .handler(({ data }) => getSinceFile(findReviewAddress(data), data))
