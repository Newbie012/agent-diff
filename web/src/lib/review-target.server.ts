import { findReviewAddress } from './review-link.server.ts'
import { getReviewOutline, keptOutline, startOutline } from './review.server.ts'

interface ReviewTarget {
  place: string
  branch: string
}

const getTargetOutline = (target: ReviewTarget, shape: { isFresh: boolean; isWhole: boolean }) =>
  getReviewOutline(findReviewAddress(target), shape)

/**
 * The outline the server already holds for the target, to send with the page, or null. Only when
 * it holds none current does a read start, so the page's own request finds it under way; a page
 * reloaded by the router no longer reads the review again each time.
 */
const openTargetOutline = (target: ReviewTarget) => {
  const address = findReviewAddress(target)
  const kept = keptOutline(address)

  if (kept === null) {
    startOutline(address)
  }

  return kept
}

/** The outline the server already holds for the target, without starting a read. */
const keptTargetOutline = (target: ReviewTarget) => keptOutline(findReviewAddress(target))

export { getTargetOutline, keptTargetOutline, openTargetOutline }
