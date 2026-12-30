import { createServerFn } from '@tanstack/react-start'

import {
  actOnRemark,
  addDraft,
  askLayers,
  editDraft,
  getBases,
  readComment,
  removeComment,
  searchBranch,
  sendDrafts,
  setBase,
  settleRead,
} from '@/lib/adiff-review.server'
import { replyComment, sendComment, settleComment } from '@/lib/adiff.server'
import type { Address } from '@/lib/adiff.server'
import { forgetExtras, getExtras } from '@/lib/review-extras.server'
import { findReviewAddress } from '@/lib/review-link.server'
import { getReviewParts } from '@/lib/review-parts.server'
import {
  reviewActSchema,
  reviewBaseSchema,
  reviewCommentSchema,
  reviewDraftSchema,
  reviewExtrasSchema,
  reviewPartsSchema,
  reviewRemarkSchema,
  reviewReplySchema,
  reviewSettleSchema,
  reviewSearchSchema,
  reviewTargetOnlySchema,
} from '@/lib/review-schema'
import { threadCodeSchema } from '@/lib/thread-code'
import { getThreadCode } from '@/lib/thread-code.server'

const ACTS = {
  remove: (address: Address, id: string) => removeComment(address, { id, removed: true }),
  restore: (address: Address, id: string) => removeComment(address, { id, removed: false }),
  read: (address: Address, id: string) => readComment(address, { id }),
  settleRead: async (address: Address) => {
    await settleRead(address)
  },
  askLayers: (address: Address) => askLayers(address),
  sendDrafts: (address: Address) => sendDrafts(address),
} as const

export const postReviewComment = createServerFn({ method: 'POST' })
  .validator(reviewCommentSchema)
  .handler(async ({ data }) => {
    const address = findReviewAddress(data)
    const extras = await getExtras(address, { isFresh: false })

    if (data.reader === 'author') {
      await addDraft(address, data)
      forgetExtras(address)

      return { ok: true, id: null }
    }

    const theirs = data.reader === 'agent' || extras.pull?.theirs === true

    return { ok: true, id: await sendComment(address, data, theirs) }
  })

export const actOnReview = createServerFn({ method: 'POST' })
  .validator(reviewActSchema)
  .handler(async ({ data }) => {
    const address = findReviewAddress(data)

    await ACTS[data.act](address, data.id)
    forgetExtras(address)

    return { ok: true }
  })

/** Only the answers a change touched, for the page to lay over its outline. */
export const loadReviewParts = createServerFn({ method: 'GET' })
  .validator(reviewPartsSchema)
  .handler(({ data }) => getReviewParts(findReviewAddress(data), data.parts))

/** The code each thread card carries in the threads view. */
export const loadThreadCode = createServerFn({ method: 'POST' })
  .validator(threadCodeSchema)
  .handler(({ data }) => getThreadCode(findReviewAddress(data), data.threads))

export const loadReviewExtras = createServerFn({ method: 'GET' })
  .validator(reviewExtrasSchema)
  .handler(({ data }) => getExtras(findReviewAddress(data), data))

export const loadReviewBases = createServerFn({ method: 'GET' })
  .validator(reviewTargetOnlySchema)
  .handler(({ data }) => getBases(findReviewAddress(data)))

export const setReviewBase = createServerFn({ method: 'POST' })
  .validator(reviewBaseSchema)
  .handler(async ({ data }) => {
    await setBase(findReviewAddress(data), data)

    return { ok: true }
  })

export const searchReview = createServerFn({ method: 'GET' })
  .validator(reviewSearchSchema)
  .handler(({ data }) => searchBranch(findReviewAddress(data), data))

export const actOnRemarkFn = createServerFn({ method: 'POST' })
  .validator(reviewRemarkSchema)
  .handler(async ({ data }) => {
    const address = findReviewAddress(data)

    await actOnRemark(address, data)
    forgetExtras(address)

    return { ok: true }
  })

export const editReviewDraft = createServerFn({ method: 'POST' })
  .validator(reviewDraftSchema)
  .handler(async ({ data }) => {
    const address = findReviewAddress(data)

    await editDraft(address, data)
    forgetExtras(address)

    return { ok: true }
  })

export const replyReviewComment = createServerFn({ method: 'POST' })
  .validator(reviewReplySchema)
  .handler(async ({ data }) => {
    await replyComment(findReviewAddress(data), data)

    return { ok: true }
  })

export const settleReviewComment = createServerFn({ method: 'POST' })
  .validator(reviewSettleSchema)
  .handler(async ({ data }) => {
    await settleComment(findReviewAddress(data), data)

    return { ok: true }
  })
