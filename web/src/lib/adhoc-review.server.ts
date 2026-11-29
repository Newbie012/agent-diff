import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, sep } from 'node:path'

import { ADHOC_DECK, readAdhocPoint, toAdhocPoint } from './adhoc-review.ts'
import type { Address } from './adiff.server.ts'
import type { ReviewBlock } from './deck-schema.ts'
import { READ_ONLY_GIT } from './git-env.server.ts'

interface AdhocLink {
  repo?: string | undefined
  worktree?: string | undefined
  branch?: string | undefined
  base?: string | undefined
}

const expandHome = (path: string) => path.replace(/^~(?=$|\/)/u, homedir())

const getRepoRoots = () =>
  (process.env['REVIEW_REPO_ROOTS'] ?? homedir())
    .split(':')
    .filter(Boolean)
    .map((root) => realpathSync(expandHome(root)))

const isUnder = (path: string, root: string) => path === root || path.startsWith(`${root}${sep}`)

const findAdhocTarget = ({ point, branch }: { point: string; branch: string }) => {
  const { repo, base } = readAdhocPoint(point)
  const real = realpathSync(repo)

  if (!getRepoRoots().some((root) => isUnder(real, root))) {
    throw new Error(`${repo} is outside REVIEW_REPO_ROOTS`)
  }

  const address: Address = { repo: real, branch, base }
  const block: ReviewBlock = { kind: 'review', branch, base, repo: real }

  return { address, block }
}

const readGit = (dir: string, args: string[]) =>
  execFileSync('git', ['-C', dir, ...args], {
    env: READ_ONLY_GIT,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
    .toString()
    .trim()

const resolveAdhocReview = (link: AdhocLink) => {
  const dir = link.worktree ?? link.repo

  if (dir === undefined) {
    throw new Error('The link names neither a repo nor a worktree')
  }

  const place = expandHome(dir)
  const common = readGit(place, ['rev-parse', '--path-format=absolute', '--git-common-dir'])
  const branch = link.branch ?? readGit(place, ['symbolic-ref', '--short', 'HEAD'])
  const point = toAdhocPoint({ repo: dirname(common), base: link.base })

  findAdhocTarget({ point, branch })

  return { deck: ADHOC_DECK, point, branch }
}

export { findAdhocTarget, resolveAdhocReview }
