import { toCommentFields, toLayerFields } from './adiff-answers.ts'
import type { AdiffLayer } from './adiff-answers.ts'
import { getProgress } from './adiff-progress.server.ts'
import { getLayers, getThreads } from './adiff.server.ts'
import type { Address } from './adiff.server.ts'
import { createCoalesced } from './coalesce.ts'
import { getLayerPatterns, LIST_REFS, readReviewCommits } from './review-commits.server.ts'
import { isStillRead, noteRead, signOf } from './review-folder.server.ts'
import {
  getReviewFile,
  keepReviews,
  keptPatch,
  readPatch,
  shasOf,
  toFileMeta,
} from './review-rows.server.ts'
import type { ReviewOutline } from './view-types.ts'
import { getRealWorktree, getWorktree, git } from './worktree.server.ts'

const toFailedOutline = (address: Address, error: unknown): ReviewOutline => ({
  branch: address.branch,
  base: { sha: '', label: address.base },
  head: { sha: '' },
  worktree: null,
  files: [],
  order: [],
  summary: '',
  isLayersStale: false,
  moved: [],
  stackEnd: null,
  unclaimedLines: 0,
  layers: [],
  tickets: [],
  topLevel: 0,
  reviewed: [],
  total: 0,
  stackProgress: null,
  since: [],
  threads: [],
  fileMarks: [],
  lineMarks: [],
  threadCounts: null,
  error: error instanceof Error ? error.message : String(error),
})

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
const reading = new Map<string, ReturnType<typeof createCoalesced<ReviewOutline>>>()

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

const makeKept = async (address: Address, isWhole: boolean) => {
  const sign = signOf(address, getReadCommits(address))
  const made = await makeOutline(address, { isWhole })

  // A failed read is shown once, never kept as what the next page load starts from.
  if (made.error === null) {
    outlines.set(outlineKey(address), made)

    if (isWhole) {
      noteRead(outlineKey(address), sign)
    }
  }

  return made
}

/**
 * One read of a review at a time. A fresh ask while it runs shares the one read after it; any
 * other ask takes the read under way, as a page that opens while its own read runs does.
 */
const readOutline = (address: Address, { isWhole = true, isFresh = true } = {}) => {
  const key = `${outlineKey(address)}|${String(isWhole)}`
  const read = reading.get(key) ?? createCoalesced(() => makeKept(address, isWhole))

  reading.set(key, read)

  return isFresh ? read() : read.current()
}

/** A commit git gives that is not the one the outline was read at. An unknown one never moved. */
const isOther = (now: string, read: string) => now !== '' && read !== '' && !now.startsWith(read)

/**
 * The kept outline still answers a fresh ask while nothing it was read from has moved: adiff's
 * files, the worktree, the branch head and the layers' refs, and where the branch meets its base,
 * which moves when the branch it is stacked on does.
 */
const isKeptCurrent = async (address: Address, kept: ReviewOutline) => {
  if (!isStillRead(outlineKey(address), signOf(address, getReadCommits(address)))) {
    return false
  }

  const now = await readReviewCommits(address, kept.base.label ?? '')

  return !isOther(now.head, kept.head.sha) && !isOther(now.base, kept.base.sha)
}

const getReviewOutline = async (
  address: Address,
  { isFresh, isWhole }: { isFresh: boolean; isWhole: boolean },
): Promise<ReviewOutline> => {
  const kept = outlines.get(outlineKey(address))

  if (kept !== undefined && (!isFresh || (isWhole && (await isKeptCurrent(address, kept))))) {
    return kept
  }

  return readOutline(address, { isWhole, isFresh })
}

const startOutline = (address: Address) => {
  void readOutline(address)
}

/**
 * The outline a page can carry and draw at once: only one nothing has moved under since it was
 * read. An older one would draw, restore the reader's place against stale rows, then jump.
 */
const keptOutline = (address: Address) =>
  isStillRead(outlineKey(address), signOf(address, getReadCommits(address)))
    ? (outlines.get(outlineKey(address)) ?? null)
    : null

const makeOutline = async (
  address: Address,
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
      branch: address.branch,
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
    return toFailedOutline(address, error)
  }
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

/**
 * What a read of the review stands on in git: the branch head, and the commit the base the link
 * names is at, so a base that moves under a kept outline is a move as a new head is. The base is
 * read in the branch's worktree, where `HEAD~3` counts back from the branch, as adiff reads it.
 */
const getBranchCommits = (address: Address) => {
  if (address.base === undefined || address.base.startsWith('-')) {
    return getBranchHead(address)
  }

  try {
    return git(getWorktree(address) ?? address.repo, [
      'rev-parse',
      `refs/heads/${address.branch}`,
      `${address.base}^{commit}`,
    ])
      .toString()
      .trim()
  } catch {
    return getBranchHead(address)
  }
}

/** The refs the kept outline's layers start and end at: a chain's branches, which move apart. */
const getLayerRefs = (address: Address) => [
  ...new Set(
    (outlines.get(outlineKey(address))?.layers ?? []).flatMap((layer) =>
      layer.range === null ? [] : [layer.range.ref, layer.range.parent],
    ),
  ),
]

const listLayerRefs = (address: Address) => {
  const patterns = getLayerPatterns(getLayerRefs(address))

  try {
    return patterns.length === 0
      ? ''
      : git(getWorktree(address) ?? address.repo, [...LIST_REFS, ...patterns])
          .toString()
          .trim()
  } catch {
    return ''
  }
}

/** The branch's commits, and each layer ref's, so a lower branch that moves is a move too. */
const getReadCommits = (address: Address) =>
  [getBranchCommits(address), listLayerRefs(address)].join('\n')

export {
  getBranchHead,
  getLayerRefs,
  getReviewOutline,
  keptOutline,
  startOutline,
  outlineKey,
  outlines,
  retagged,
  openFirst,
}
