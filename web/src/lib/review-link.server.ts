import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, sep } from 'node:path'

import type { Address } from './adiff.server.ts'
import { READ_ONLY_GIT } from './git-env.server.ts'
import { readPlace, toPlace } from './review-place.ts'

interface ReviewLink {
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

const findReviewAddress = ({ place, branch }: { place: string; branch: string }): Address => {
  const { repo, base } = readPlace(place)
  const real = realpathSync(repo)

  if (!getRepoRoots().some((root) => isUnder(real, root))) {
    throw new Error(`${repo} is outside REVIEW_REPO_ROOTS`)
  }

  return { repo: real, branch, base }
}

const readGit = (dir: string, args: string[]) =>
  execFileSync('git', ['-C', dir, ...args], {
    env: READ_ONLY_GIT,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
    .toString()
    .trim()

const resolveReview = (link: ReviewLink) => {
  const dir = link.worktree ?? link.repo

  if (dir === undefined) {
    throw new Error('The link names neither a repo nor a worktree')
  }

  const opened = expandHome(dir)
  const common = readGit(opened, ['rev-parse', '--path-format=absolute', '--git-common-dir'])
  const branch = link.branch ?? readGit(opened, ['symbolic-ref', '--short', 'HEAD'])
  const place = toPlace({ repo: dirname(common), base: link.base })

  findReviewAddress({ place, branch })

  return { place, branch }
}

export { findReviewAddress, resolveReview }
