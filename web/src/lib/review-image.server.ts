import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'

import type { Address } from './adiff.server.ts'
import { getImageType } from './review-rows.server.ts'
import { findReviewBlock } from './review-target.server.ts'
import { getWorktree, git } from './worktree.server.ts'

const SHA = /^[0-9a-f]{4,40}$/u

const readCurrent = (address: Address, file: string) => {
  const worktree = getWorktree(address)

  if (worktree === null) {
    return null
  }

  const root = realpathSync(worktree)
  const full = path.resolve(root, file)

  if (!full.startsWith(`${root}${path.sep}`) || !existsSync(full) || !statSync(full).isFile()) {
    return null
  }

  return readFileSync(full)
}

const readBefore = (address: Address, { file, sha }: { file: string; sha: string }) => {
  if (!SHA.test(sha) || file.startsWith('-') || file.includes('..')) {
    return null
  }

  try {
    return git(address.repo, ['show', `${sha}:${file}`])
  } catch {
    return null
  }
}

interface ImageRequest {
  deck: string
  point: string
  branch: string
  side: 'old' | 'new'
  file: string
  sha: string
}

const readReviewImage = (request: ImageRequest) => {
  const type = getImageType(request.file)

  if (type === undefined) {
    return null
  }

  const address = findReviewBlock(request)

  const bytes =
    request.side === 'new'
      ? readCurrent(address, request.file)
      : readBefore(address, { file: request.file, sha: request.sha })

  return bytes === null ? null : { bytes, type }
}

export { readReviewImage }
export type { ImageRequest }
