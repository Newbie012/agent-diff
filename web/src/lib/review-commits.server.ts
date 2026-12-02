import type { Address } from './adiff.server.ts'
import { readGit } from './git-head.server.ts'
import { getWorktree } from './worktree.server.ts'

/** A ref git would take for an option, which no base a link or adiff names ever is. */
const isOption = (ref: string) => ref.startsWith('-')

const branchRef = (address: Address) => `refs/heads/${address.branch}`

/**
 * Where the review's git runs: the branch's worktree, so a base such as `HEAD~3` counts back from
 * the branch as adiff counts it, else the repository.
 */
const getGitRoot = (address: Address) => {
  try {
    return getWorktree(address) ?? address.repo
  } catch {
    return address.repo
  }
}

/** What one git prints, or empty when git cannot answer this time. */
const readOrEmpty = async (address: Address, args: readonly string[]) => {
  try {
    return await readGit(getGitRoot(address), args)
  } catch {
    return ''
  }
}

const readRef = (address: Address, ref: string) =>
  readOrEmpty(address, ['rev-parse', '--verify', '--quiet', ref])

/**
 * The commits a review's diff is read between, as git has them now: the branch head, and where
 * the branch meets its base (`git merge-base`, as adiff finds it). `base` is the base adiff
 * answered with, used when the link names none. A commit git cannot find comes back empty, so the
 * page compares only what it knows.
 */
const readReviewCommits = async (address: Address, base: string) => {
  const ref = address.base ?? base
  const isKnown = ref !== '' && !isOption(ref)

  const [head, mergeBase] = await Promise.all([
    readRef(address, branchRef(address)),
    isKnown ? readOrEmpty(address, ['merge-base', ref, branchRef(address)]) : '',
  ])

  return { head, base: mergeBase }
}

/**
 * The refs a review's stream watches for a move: the branch, and the base when the link names
 * one, each resolved to its commit.
 */
const watchedRefs = (address: Address) =>
  address.base === undefined || isOption(address.base)
    ? [branchRef(address)]
    : [branchRef(address), `${address.base}^{commit}`]

/** How often the stream asks git where the branch and its base are. */
const COMMITS_MS = 2000

/** Whether any ref git read now is at another commit than it was. A ref it could not read never is. */
const hasMoved = (seen: Map<string, string>, read: readonly (readonly [string, string])[]) => {
  const isMoved = read.some(([ref, sha]) => sha !== '' && (seen.get(ref) ?? sha) !== sha)

  read.forEach(([ref, sha]) => {
    if (sha !== '') {
      seen.set(ref, sha)
    }
  })

  return isMoved
}

/**
 * Tells `moved` when the branch head, or the base the link names, resolves to another commit. Each
 * check runs git without stopping the server, and a check still running skips the next.
 */
const watchCommits = (address: Address, tell: () => void) => {
  const refs = watchedRefs(address)
  const seen = new Map<string, string>()
  const kept = { isBusy: false, isStopped: false }

  const check = async () => {
    if (kept.isBusy) {
      return
    }

    kept.isBusy = true

    const read = await Promise.all(
      refs.map(async (ref) => [ref, await readRef(address, ref)] as const),
    )

    kept.isBusy = false

    if (!kept.isStopped && hasMoved(seen, read)) {
      tell()
    }
  }

  void check()

  const timer = setInterval(() => void check(), COMMITS_MS)

  return () => {
    kept.isStopped = true
    clearInterval(timer)
  }
}

export { readReviewCommits, watchCommits }
