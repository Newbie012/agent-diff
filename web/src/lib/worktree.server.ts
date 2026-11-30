import { execFileSync } from 'node:child_process'
import { realpathSync, statSync, watch } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import { join } from 'node:path'

import type { Address } from './adiff.server.ts'
import { READ_ONLY_GIT } from './git-env.server.ts'

const MAX_BUFFER = 67_108_864

/** A porcelain status entry is two status letters, a space, then the path. */
const STATUS_WIDTH = 2
const PATH_AT = 3

/** How long the files must be still before the worktree is looked at again. */
const SETTLE_MS = 300

const git = (repo: string, args: string[]) =>
  execFileSync('git', ['-C', repo, ...args], {
    maxBuffer: MAX_BUFFER,
    env: READ_ONLY_GIT,
    stdio: ['ignore', 'pipe', 'ignore'],
  })

/**
 * How long a repository's worktree list stands. Who answers the review asks for it on every look
 * a listening agent takes, twice a second, and each ask ran git with the server stopped.
 */
const WORKTREES_MS = 5000

const worktreeLists = new Map<string, { at: number; porcelain: string }>()

const listWorktrees = (repo: string) => {
  const known = worktreeLists.get(repo)

  if (known !== undefined && Date.now() - known.at < WORKTREES_MS) {
    return known.porcelain
  }

  const porcelain = git(repo, ['worktree', 'list', '--porcelain']).toString()

  worktreeLists.set(repo, { at: Date.now(), porcelain })

  return porcelain
}

const getWorktree = (address: Address) => {
  const entries = listWorktrees(address.repo).split('\n\n')

  const entry = entries.find((candidate) =>
    candidate.split('\n').includes(`branch refs/heads/${address.branch}`),
  )

  return entry?.split('\n')[0]?.replace(/^worktree /u, '') ?? null
}

const getRealWorktree = (address: Address) => {
  try {
    const worktree = getWorktree(address)

    return worktree === null ? null : realpathSync(worktree)
  } catch {
    return null
  }
}

const statOf = (worktree: string, path: string) => {
  try {
    const { mtimeMs, size } = statSync(join(worktree, path))

    return `${path}:${String(mtimeMs)}:${String(size)}`
  } catch {
    return `${path}:gone`
  }
}

/**
 * A cheap mark of what the worktree holds beyond its last commit: every file git calls changed or
 * new, with its time and size. It moves when an uncommitted file is written again, which git's
 * status alone would not show. Ignored files never count.
 */
const getWorktreeMark = (worktree: string) => {
  try {
    const entries = git(worktree, ['status', '--porcelain=v1', '-z', '--untracked-files=all'])
      .toString()
      .split('\0')
      .filter(Boolean)

    return entries
      .map((entry) => `${entry.slice(0, STATUS_WIDTH)} ${statOf(worktree, entry.slice(PATH_AT))}`)
      .join('\n')
  } catch {
    return ''
  }
}

const isInsideGit = (name: string | null) =>
  name === null || name === '.git' || name.startsWith(`.git/`) || name.includes('node_modules/')

const startWatch = (worktree: string, onEvent: (name: string | null) => void): FSWatcher | null => {
  try {
    return watch(worktree, { recursive: true }, (_event, name) => {
      onEvent(name)
    })
  } catch {
    return null
  }
}

/**
 * Calls `onChange` when the worktree's uncommitted files change: written, added, removed or reverted.
 * The file system says something moved, then the mark decides, so a build writing ignored files or
 * git rewriting its own folder tells nobody. Returns the stop, or null when the folder cannot be
 * watched.
 */
const watchWorktree = (worktree: string, onChange: () => void) => {
  const kept = {
    mark: getWorktreeMark(worktree),
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  }

  const look = () => {
    const now = getWorktreeMark(worktree)

    if (now !== kept.mark) {
      kept.mark = now
      onChange()
    }
  }

  const watcher = startWatch(worktree, (name) => {
    if (isInsideGit(name)) {
      return
    }

    clearTimeout(kept.timer)
    kept.timer = setTimeout(look, SETTLE_MS)
  })

  if (watcher === null) {
    return null
  }

  watcher.on('error', () => {
    watcher.close()
  })

  return () => {
    clearTimeout(kept.timer)
    watcher.close()
  }
}

export { getRealWorktree, getWorktree, getWorktreeMark, git, watchWorktree }
