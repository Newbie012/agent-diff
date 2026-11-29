import { toCommentFields, toLayerFields } from './adiff-answers.ts'
import type { AdiffLayer } from './adiff-answers.ts'
import { getProgress } from './adiff-progress.server.ts'
import { getLayers, getThreads } from './adiff.server.ts'
import type { Address } from './adiff.server.ts'
import { createCoalesced } from './coalesce.ts'
import { loadDeck, loadPoints } from './deck-files.server.ts'
import type { Block, Deck, ReviewBlock } from './deck-schema.ts'
import { isJustRead, isStillRead, noteRead, signOf } from './review-folder.server.ts'
import {
  getReviewFile,
  keepReviews,
  keptPatch,
  readPatch,
  shasOf,
  toFileMeta,
} from './review-rows.server.ts'
import type { RenderedReview, ReviewOutline } from './view-types.ts'
import { getRealWorktree, git } from './worktree.server.ts'

const getBaseRef = (block: ReviewBlock) =>
  typeof block.base === 'string' ? block.base : (block.base?.label ?? block.base?.sha)

const toAddress = (deck: Deck, block: ReviewBlock): Address => ({
  repo: block.repo ?? deck.repo,
  branch: block.branch,
  base: getBaseRef(block),
})

const toFailedReview = (block: ReviewBlock, error: unknown): RenderedReview => ({
  kind: 'review',
  title: block.title,
  branch: block.branch,
  base: { sha: '', label: getBaseRef(block) },
  head: { sha: '' },
  worktree: null,
  files: [],
  order: [],
  summary: '',
  isLayersStale: false,
  unclaimedLines: 0,
  layers: [],
  tickets: [],
  topLevel: 0,
  reviewed: [],
  total: 0,
  since: [],
  threads: [],
  fileMarks: [],
  lineMarks: [],
  threadCounts: null,
  error: error instanceof Error ? error.message : String(error),
})

const toFailedOutline = (block: ReviewBlock, error: unknown): ReviewOutline => {
  const { kind: _kind, title: _title, ...rest } = toFailedReview(block, error)

  return rest
}

/**
 * The outline carries every file's meta but no rows: the page loads the open file's rows on its
 * own, and an outline reread on every change stays small however large the diff is. The first
 * file is rendered here in the background, so its request finds it ready.
 */
const warmFile = async (address: Address, file: { path: string; fingerprint: string }) => {
  try {
    await getReviewFile(address, file)
  } catch {
    // The page asks for the file again and shows what went wrong then.
  }
}

const openFirst = async (address: Address, { isWhole }: { isWhole: boolean }) => {
  const kept = isWhole ? undefined : keptPatch(address)
  const patch = kept ?? (await readPatch(address))
  const shas = shasOf(patch)
  const files = patch.files.map((file) => toFileMeta(file, shas))
  const shown = files.find((file) => file.path === patch.order[0])

  if (shown !== undefined) {
    setImmediate(() => {
      void warmFile(address, shown)
    })
  }

  return { patch, files }
}

const outlines = keepReviews<ReviewOutline>()
const reading = new Map<string, () => Promise<ReviewOutline>>()

const outlineKey = (address: Address) => `${address.repo}|${address.branch}|${address.base ?? ''}`

/** The spans each patch was read with: rows carry their layers, so new spans need a new read. */
const spansRead = new Map<string, string>()

const spansOf = (layers: readonly AdiffLayer[]) =>
  JSON.stringify(layers.map((layer) => layer.spans))

type Opened = Awaited<ReturnType<typeof openFirst>>

/** The patch, read again when the layers moved since it was read, so its rows name them right. */
const retagged = async (
  address: Address,
  { isWhole, opened, layers }: { isWhole: boolean; opened: Opened; layers: readonly AdiffLayer[] },
) => {
  const key = outlineKey(address)
  const isSame = isWhole || spansRead.get(key) === spansOf(layers)
  const tagged = isSame ? opened : await openFirst(address, { isWhole: true })

  spansRead.set(key, spansOf(layers))

  return tagged
}

const makeKept = async (address: Address, block: ReviewBlock, isWhole: boolean) => {
  const sign = signOf(address, getBranchHead(address))
  const made = await makeOutline(address, block, { isWhole })

  // A failed read is shown once, never kept as what the next page load starts from.
  if (made.error === null) {
    outlines.set(outlineKey(address), made)

    if (isWhole) {
      noteRead(outlineKey(address), sign)
    }
  }

  return made
}

/** One read of a review at a time; asks while it runs share the one read after it. */
const readOutline = (address: Address, block: ReviewBlock, isWhole = true) => {
  const key = `${outlineKey(address)}|${String(isWhole)}`
  const read = reading.get(key) ?? createCoalesced(() => makeKept(address, block, isWhole))

  reading.set(key, read)

  return read()
}

const getReviewOutline = (
  address: Address,
  block: ReviewBlock,
  { isFresh, isWhole }: { isFresh: boolean; isWhole: boolean },
): Promise<ReviewOutline> => {
  const kept = outlines.get(outlineKey(address))

  const isKeptEnough =
    !isFresh ||
    (isWhole && isJustRead(outlineKey(address), signOf(address, getBranchHead(address))))

  return isKeptEnough && kept !== undefined
    ? Promise.resolve(kept)
    : readOutline(address, block, isWhole)
}

const startOutline = (address: Address, block: ReviewBlock) => {
  void readOutline(address, block)
}

/**
 * The outline a page can carry and draw at once: only one nothing has moved under since it was
 * read. An older one would draw, restore the reader's place against stale rows, then jump.
 */
const keptOutline = (address: Address) =>
  isStillRead(outlineKey(address), signOf(address, getBranchHead(address)))
    ? (outlines.get(outlineKey(address)) ?? null)
    : null

const makeOutline = async (
  address: Address,
  block: ReviewBlock,
  { isWhole }: { isWhole: boolean },
): Promise<ReviewOutline> => {
  try {
    const [opened, told, progress, listed] = await Promise.all([
      openFirst(address, { isWhole }),
      getLayers(address),
      getProgress(address),
      getThreads(address),
    ])

    const { patch, files } = await retagged(address, { isWhole, opened, layers: told.layers })

    return {
      branch: block.branch,
      base: { sha: patch.mergeBase, label: patch.base },
      head: { sha: patch.head },
      worktree: getRealWorktree(address),
      files,
      order: patch.order,
      ...toLayerFields(told),
      ...progress,
      ...toCommentFields(listed),
      error: null,
    }
  } catch (error) {
    return toFailedOutline(block, error)
  }
}

const getAllBlocks = (blocks: Block[], options: { blocks?: Block[] | undefined }[]) => [
  ...blocks,
  ...options.flatMap((option) => option.blocks ?? []),
]

const findDeckTarget = ({
  deck,
  point,
  branch,
}: {
  deck: string
  point: string
  branch: string
}) => {
  const loaded = loadDeck(deck)
  const found = loadPoints(deck).find((candidate) => candidate.id === point)

  const block = getAllBlocks(found?.blocks ?? [], found?.options ?? []).find(
    (candidate): candidate is ReviewBlock =>
      candidate.kind === 'review' && candidate.branch === branch,
  )

  if (block === undefined) {
    throw new Error(`no review of ${branch} on point ${point}`)
  }

  return { address: toAddress(loaded, block), block }
}

const getBranchHead = (address: Address) => {
  try {
    return git(address.repo, ['rev-parse', `refs/heads/${address.branch}`])
      .toString()
      .trim()
  } catch {
    return ''
  }
}

export {
  findDeckTarget,
  getBranchHead,
  getReviewOutline,
  keptOutline,
  startOutline,
  toFailedReview,
  toAddress,
  outlineKey,
  outlines,
  retagged,
  openFirst,
}
