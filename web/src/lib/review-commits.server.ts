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

/**
 * The patterns `git for-each-ref` takes for the refs a stack's layers name: a branch, a remote's
 * branch, a tag, or a full ref name. A commit named by its hash matches none, and never moves.
 */
const getLayerPatterns = (names: readonly string[]) =>
  names.flatMap((name) => {
    if (name === '' || isOption(name)) {
      return []
    }

    const whole = name.startsWith('refs/') ? [name] : []

    return [`refs/heads/${name}`, `refs/remotes/${name}`, `refs/tags/${name}`, ...whole]
  })

const LIST_REFS = ['for-each-ref', '--format=%(refname) %(objectname)']

const toPairs = (listed: string) =>
  listed
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => {
      const [ref = '', sha = ''] = line.split(' ')

      return [ref, sha] as const
    })

/** Each ref a stack's layers name that git has, with its commit. A chain's branches move apart. */
const readLayerRefs = async (address: Address, names: readonly string[]) => {
  const patterns = getLayerPatterns(names)

  return patterns.length === 0
    ? []
    : toPairs(await readOrEmpty(address, [...LIST_REFS, ...patterns]))
}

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
 * Tells `moved` when the branch head, the base the link names, or a ref a layer names resolves to
 * another commit. A chain's lower branch moves without the head, and its layer's diff with it.
 * Each check runs git without stopping the server, and a check still running skips the next.
 */
const watchCommits = (
  address: Address,
  tell: () => void,
  layerRefs: () => readonly string[] = () => [],
) => {
  const refs = watchedRefs(address)
  const seen = new Map<string, string>()
  const kept = { isBusy: false, isStopped: false }

  const check = async () => {
    if (kept.isBusy) {
      return
    }

    kept.isBusy = true

    const [branch, layers] = await Promise.all([
      Promise.all(refs.map(async (ref) => [ref, await readRef(address, ref)] as const)),
      readLayerRefs(address, layerRefs()),
    ])

    const read = [...branch, ...layers]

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

export { getLayerPatterns, LIST_REFS, readReviewCommits, watchCommits }
