import { findAdhocTarget } from './adhoc-review.server.ts'
import { ADHOC_DECK } from './adhoc-review.ts'
import { findDeckTarget, getReviewOutline, keptOutline, startOutline } from './review.server.ts'

interface ReviewTarget {
  deck: string
  point: string
  branch: string
}

const findReviewTarget = (target: ReviewTarget) =>
  target.deck === ADHOC_DECK ? findAdhocTarget(target) : findDeckTarget(target)

const findReviewBlock = (target: ReviewTarget) => findReviewTarget(target).address

const getTargetOutline = (target: ReviewTarget, shape: { isFresh: boolean; isWhole: boolean }) => {
  const { address, block } = findReviewTarget(target)

  return getReviewOutline(address, block, shape)
}

/**
 * The outline the server already holds for the target, to send with the page, or null. Only when
 * it holds none current does a read start, so the page's own request finds it under way; a page
 * reloaded by the router no longer reads the review again each time.
 */
const openTargetOutline = (target: ReviewTarget) => {
  const { address, block } = findReviewTarget(target)
  const kept = keptOutline(address)

  if (kept === null) {
    startOutline(address, block)
  }

  return kept
}

/** The outline the server already holds for the target, without starting a read. */
const keptTargetOutline = (target: ReviewTarget) => keptOutline(findReviewTarget(target).address)

export { findReviewBlock, getTargetOutline, keptTargetOutline, openTargetOutline }
