import { createHash } from 'node:crypto'
import path from 'node:path'

import { getSince } from './adiff-progress.server.ts'
import { getPatch } from './adiff.server.ts'
import type { Address, PatchFile, PatchRow } from './adiff.server.ts'
import type { FileDiff, Row } from './diff-types.ts'
import { toRendered } from './highlight.server.ts'
import { keepRecent, REVIEWS_KEPT } from './keep-recent.ts'
import type { RenderedReviewFile, RenderedRow } from './view-types.ts'

const IMAGE_TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
}

const OPS = { context: ' ', added: '+', removed: '-', note: ' ' } as const

const STATUSES = {
  added: 'added',
  deleted: 'deleted',
  renamed: 'renamed',
  copied: 'copied',
  changed: 'modified',
} as const

const getImageType = (file: string) => IMAGE_TYPES[path.extname(file).toLowerCase()]

const toRow = (row: PatchRow): Row => [OPS[row.kind], row.old ?? null, row.new ?? null, row.text]

const getSource = (rows: PatchRow[]) => {
  const old = rows.filter((row) => row.old !== undefined)

  return (old.length > 0 ? old : rows.filter((row) => row.new !== undefined)).map((row) => row.text)
}

/**
 * The line adiff adds saying where a renamed or copied file came from. The file's status and previous
 * path already say it, and drawn as a row it was a line of code with no number, folded to "…".
 */
const MOVED_NOTE = /^(?:renamed|copied) from /u

const isCode = (row: PatchRow) => row.kind !== 'note' || !MOVED_NOTE.test(row.text)

const toFileDiff = (
  file: PatchFile,
  { head, mergeBase }: { head: string; mergeBase: string },
): FileDiff => {
  const rows = file.hunks.flatMap((hunk) => hunk.rows).filter((row) => isCode(row))

  return {
    path: file.path,
    oldSha: file.status === 'added' ? null : mergeBase,
    newSha: file.status === 'deleted' ? null : head,
    proposed: false,
    oldAbs: null,
    oldRoot: null,
    newAbs: null,
    newRoot: null,
    isNew: file.status === 'added',
    source: getSource(rows),
    rows: rows.map((row) => toRow(row)),
  }
}

const getImage = (file: PatchFile) =>
  getImageType(file.path) === undefined
    ? null
    : { old: file.status !== 'added', new: file.status !== 'deleted' }

const hash = (text: string) => createHash('sha1').update(text).digest('hex')

/**
 * What a file's rows are drawn from: its content and the base it is read against, never the
 * branch head, so a commit that leaves a file alone leaves its rows cached on both sides.
 */
const getFingerprint = (file: PatchFile, shas: { head: string; mergeBase: string }) =>
  hash(JSON.stringify([shas.mergeBase, file.status, file.previousPath, file.blob, file.hunks]))

const toFileMeta = (
  file: PatchFile,
  shas: { head: string; mergeBase: string },
): RenderedReviewFile => ({
  path: file.path,
  oldSha: file.status === 'added' ? null : shas.mergeBase,
  newSha: file.status === 'deleted' ? null : shas.head,
  proposed: false,
  isNew: file.status === 'added',
  rows: [],
  status: STATUSES[file.status],
  previousPath: file.previousPath === '' ? file.path : file.previousPath,
  isBinary: file.binary,
  isGenerated: file.generated,
  image: getImage(file),
  fingerprint: getFingerprint(file, shas),
  enclosedBy: [],
  added: file.added,
  removed: file.removed,
  blob: file.blob,
})

/**
 * The rendered rows, each with the layers adiff says hold it and the layers that keep it in place
 * quiet, matched one for one.
 */
const withLayers = (file: PatchFile, rows: RenderedRow[]) => {
  const drawn = file.hunks.flatMap((hunk) => hunk.rows).filter((row) => isCode(row))

  return rows.map((row, index) => {
    const layers = drawn[index]?.layers ?? []
    const quietIn = drawn[index]?.quietIn ?? []
    const tagged = layers.length === 0 ? row : { ...row, layers }

    return quietIn.length === 0 ? tagged : { ...tagged, quietIn }
  })
}

const toReviewFile = (
  file: PatchFile,
  { shas, fingerprint }: { shas: { head: string; mergeBase: string }; fingerprint: string },
): RenderedReviewFile => {
  const rendered = toRendered(toFileDiff(file, shas))

  return {
    ...toFileMeta(file, shas),
    ...rendered,
    rows: withLayers(file, rendered.rows),
    fingerprint,
    enclosedBy: file.enclosedBy,
  }
}

const FILES_KEPT = 400

const rendered = keepRecent<RenderedReviewFile>(FILES_KEPT)

const keep = (key: string, file: RenderedReviewFile) => rendered.set(key, file)

/** Whole reviews, kept for the few a reviewer moves between. */
const keepReviews = <Value>() => keepRecent<Value>(REVIEWS_KEPT)

type Patch = Awaited<ReturnType<typeof getPatch>>

/** A whole branch's patch is megabytes; only the reviews read last stay in memory. */
const patches = keepReviews<Patch>()

const addressKey = (address: Address) => `${address.repo}|${address.branch}|${address.base ?? ''}`

const readPatch = async (address: Address) => {
  const patch = await getPatch(address, { context: 'all' })

  patches.set(addressKey(address), patch)

  return patch
}

const keptPatch = (address: Address) => patches.get(addressKey(address))

const shasOf = (patch: Patch) => ({ head: patch.head, mergeBase: patch.mergeBase || patch.base })

const fromKept = (
  address: Address,
  { file, fingerprint }: { file: string; fingerprint: string },
) => {
  const patch = keptPatch(address)
  const found = patch?.files.find((candidate) => candidate.path === file)

  if (patch === undefined || found === undefined) {
    return null
  }

  const shas = shasOf(patch)

  return toFileMeta(found, shas).fingerprint === fingerprint ? { found, shas } : null
}

const renderFile = async (address: Address, file: string) => {
  const patch = await getPatch(address, { context: 'all', file })
  const shas = { head: patch.head, mergeBase: patch.mergeBase || patch.base }
  const found = patch.files.find((candidate) => candidate.path === file)

  if (found === undefined) {
    throw new Error(`${file} is not in this diff any more`)
  }

  return { found, shas }
}

const getReviewFile = async (
  address: Address,
  { path: file, fingerprint }: { path: string; fingerprint: string },
) => {
  const key = `${address.repo}|${address.branch}|${address.base ?? ''}|${file}|${fingerprint}`
  const kept = rendered.get(key)

  if (kept !== undefined) {
    return kept
  }

  const { found, shas } =
    fromKept(address, { file, fingerprint }) ?? (await renderFile(address, file))

  const read = toFileMeta(found, shas).fingerprint

  // A file that moved again since the outline answers under its own version and is not kept.
  if (read !== fingerprint) {
    return toReviewFile(found, { shas, fingerprint: read })
  }

  return keep(key, toReviewFile(found, { shas, fingerprint }))
}

/** One file from the version marked reviewed to now, drawn as the branch's files are. */
const getSinceFile = async (
  address: Address,
  {
    path: file,
    reviewed,
    blob,
    layer,
  }: { path: string; reviewed: string; blob: string; layer?: string | undefined },
) => {
  const key = `${address.repo}|${address.branch}|${file}|since|${reviewed}|${blob}|${layer ?? ''}`
  const kept = rendered.get(key)

  if (kept !== undefined) {
    return kept
  }

  const found = await getSince(address, file, layer)
  const shas = { head: keptPatch(address)?.head ?? '', mergeBase: reviewed }

  return found === null
    ? null
    : keep(key, { ...toReviewFile(found, { shas, fingerprint: hash(key) }), isSince: true })
}

export {
  getImageType,
  keep,
  rendered,
  toReviewFile,
  getReviewFile,
  keepReviews,
  getSinceFile,
  hash,
  keptPatch,
  readPatch,
  shasOf,
  toFileMeta,
}
