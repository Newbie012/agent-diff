import { execFileSync } from 'node:child_process'
import { readdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { watch } from './adiff-process.server.ts'
import type { Address } from './adiff.server.ts'
import { READ_ONLY_GIT } from './git-env.server.ts'
import { getRealWorktree, getWorktreeMark } from './worktree.server.ts'

/** The file a listening agent rewrites every half second: it says nothing about the review. */
const HEARTBEAT = 'watch.json'

const getAdiffRoot = () => process.env['ADIFF_ROOT'] ?? join(homedir(), '.adiff')

/** Adiff keys a review by `<git common dir>#<branch>`, each run of other characters as "-". */
/** A repository's git folder never moves, so git is asked for it once per repository. */
const commonDirs = new Map<string, string>()

const getCommonDir = (repo: string) => {
  const known = commonDirs.get(repo)

  if (known !== undefined) {
    return known
  }

  const common = execFileSync(
    'git',
    ['-C', repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'],
    { env: READ_ONLY_GIT, stdio: ['ignore', 'pipe', 'ignore'] },
  )
    .toString()
    .trim()

  const real = realpathSync(common)

  commonDirs.set(repo, real)

  return real
}

const getReviewKey = (address: Address) =>
  `${getCommonDir(address.repo)}#${address.branch}`.replaceAll(/[^a-zA-Z0-9]+/gu, '-')

/** Where adiff keeps a review's comments, marks, layers and drafts, or null when git cannot say. */
const getReviewFolder = (address: Address) => {
  try {
    return join(getAdiffRoot(), 'branches', getReviewKey(address))
  } catch {
    return null
  }
}

const markOf = (folder: string, name: string) => {
  try {
    const { mtimeMs, size } = statSync(join(folder, name))

    return `${name}:${String(mtimeMs)}:${String(size)}`
  } catch {
    return `${name}:gone`
  }
}

/**
 * A cheap mark of the review's files, the heartbeat aside, which says whether an outline read is
 * still current. A folder that is not there yet has the empty mark.
 */
const getFolderMark = (folder: string) => {
  try {
    return readdirSync(folder)
      .filter((name) => name !== HEARTBEAT)
      .toSorted()
      .map((name) => markOf(folder, name))
      .join('\n')
  } catch {
    return ''
  }
}

const places = new Map<string, { folder: string | null; worktree: string | null }>()

const placesOf = (address: Address) => {
  const key = `${address.repo}|${address.branch}`

  const known = places.get(key) ?? {
    folder: getReviewFolder(address),
    worktree: getRealWorktree(address),
  }

  places.set(key, known)

  return known
}

/**
 * What a read of the review depends on: the branch head, the times of adiff's files for it, and the
 * worktree's uncommitted files.
 */
const signOf = (address: Address, head: string) => {
  const { folder, worktree } = placesOf(address)

  return [
    head,
    folder === null ? '' : getFolderMark(folder),
    worktree === null ? '' : getWorktreeMark(worktree),
  ].join('\n')
}

/** How long a whole read answers the next request for a fresh one, when nothing moved since. */
const JUST_READ_MS = 2000

const justRead = new Map<string, { sign: string; at: number }>()

const noteRead = (key: string, sign: string) => {
  justRead.set(key, { sign, at: Date.now() })
}

/**
 * A page that opens asks for the outline it can have at once, then for a fresh one. When the first
 * had to be read, the second would read the same thing again, seconds of adiff on a large branch,
 * so a whole read that has just ended answers it while the head and adiff's files are as they were.
 */
const isJustRead = (key: string, sign: string) => {
  const read = justRead.get(key)

  return read !== undefined && Date.now() - read.at < JUST_READ_MS && read.sign === sign
}

/** Nothing the outline was read from has moved since: the head, adiff's files and the worktree. */
const isStillRead = (key: string, sign: string) => justRead.get(key)?.sign === sign

/** Tells `onChange` what changed in the review, as adiff's watch names it, until the watch is lost. */
const watchReview = (
  address: Address,
  handlers: { onChange: (what: string[]) => void; onLost: () => void },
) => watch(['--repo', address.repo, '--branch', address.branch], handlers)

export {
  getAdiffRoot,
  getReviewFolder,
  getReviewKey,
  isJustRead,
  isStillRead,
  noteRead,
  signOf,
  watchReview,
}
