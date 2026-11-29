import { createServerFn } from '@tanstack/react-start'
import * as v from 'valibot'

import { prewarm } from '@/lib/adiff-process.server'
import { markReviewed } from '@/lib/adiff.server'
import { listDecks, loadDeck } from '@/lib/deck-files.server'
import {
  addComment,
  getLiveState,
  putAnswer,
  saveUpload,
  setResolved,
} from '@/lib/deck-state.server'
import { getDeckSummary, getPointStamp, getPointView } from '@/lib/deck-view.server'
import {
  answerInputSchema,
  newCommentSchema,
  resolveInputSchema,
  reviewFileSchema,
  reviewMarkSchema,
  reviewSinceSchema,
  reviewOutlineSchema,
  uploadInputSchema,
} from '@/lib/live-schema'
import { getReviewFile, getSinceFile } from '@/lib/review-rows.server'
import { findReviewBlock, getTargetOutline } from '@/lib/review-target.server'

const deckInput = v.object({ deck: v.string() })
const pointInput = v.object({ deck: v.string(), point: v.string() })

export const getDecks = createServerFn({ method: 'GET' }).handler(() =>
  listDecks().map((name) => {
    const deck = loadDeck(name)

    return { name, title: deck.title, points: deck.order.length }
  }),
)

export const getDeck = createServerFn({ method: 'GET' })
  .validator(deckInput)
  .handler(({ data }) => ({ summary: getDeckSummary(data.deck), live: getLiveState(data.deck) }))

export const getPoint = createServerFn({ method: 'GET' })
  .validator(pointInput)
  .handler(({ data }) => {
    prewarm()

    return getPointView(data.deck, data.point)
  })

export const getPointVersion = createServerFn({ method: 'GET' })
  .validator(pointInput)
  .handler(({ data }) => getPointStamp(data.deck, data.point))

export const getLive = createServerFn({ method: 'GET' })
  .validator(deckInput)
  .handler(({ data }) => getLiveState(data.deck))

export const postComment = createServerFn({ method: 'POST' })
  .validator(newCommentSchema)
  .handler(({ data }) => addComment(data))

export const resolveComment = createServerFn({ method: 'POST' })
  .validator(resolveInputSchema)
  .handler(({ data }) => {
    setResolved(data.deck, data.id, data.resolved)

    return { ok: true }
  })

export const saveAnswer = createServerFn({ method: 'POST' })
  .validator(answerInputSchema)
  .handler(({ data }) => {
    const answer = { choice: data.choice, note: data.note, updatedAt: new Date().toISOString() }

    putAnswer(data.deck, data.point, answer)

    return answer
  })

export const uploadImage = createServerFn({ method: 'POST' })
  .validator(uploadInputSchema)
  .handler(({ data }) => ({ path: saveUpload(data.deck, data.type, data.data) }))

export const markReviewFile = createServerFn({ method: 'POST' })
  .validator(reviewMarkSchema)
  .handler(async ({ data }) => {
    const layers = await markReviewed(findReviewBlock(data), data)

    return { ok: true, layers }
  })

export const loadReviewOutline = createServerFn({ method: 'GET' })
  .validator(reviewOutlineSchema)
  .handler(({ data }) => getTargetOutline(data, data))

export const loadReviewFile = createServerFn({ method: 'GET' })
  .validator(reviewFileSchema)
  .handler(({ data }) => getReviewFile(findReviewBlock(data), data))

export const loadSinceFile = createServerFn({ method: 'GET' })
  .validator(reviewSinceSchema)
  .handler(({ data }) => getSinceFile(findReviewBlock(data), data))
