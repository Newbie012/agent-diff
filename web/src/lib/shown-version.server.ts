import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { readGitBytes } from './git-head.server.ts'

/** The file on screen when it is not the one on disk: a layer's version, copied out of git. */
type Shown = { file: string; copy: string } | null

const COPIES = path.join(tmpdir(), 'adiff-hover')

const blobOf = (bytes: Buffer) =>
  createHash('sha1')
    .update(`blob ${String(bytes.length)}\0`)
    .update(bytes)
    .digest('hex')

const sourceOf = (file: string, shown: Shown) => (shown?.file === file ? shown.copy : file)

const copyOf = (file: string, shown: Shown) => (shown?.file === file ? shown.copy : undefined)

/**
 * Where tsserver reads the version on screen: null when it is the file on disk, else a copy of
 * that blob. A layer shows the file as the layer left it, and its lines are not the worktree's.
 */
const findShown = async (root: string, file: string, blob: string): Promise<Shown> => {
  if (blob === '' || blobOf(readFileSync(file)).startsWith(blob)) {
    return null
  }

  const copy = path.join(COPIES, `${blob}${path.extname(file)}`)

  if (!existsSync(copy)) {
    mkdirSync(COPIES, { recursive: true })
    writeFileSync(copy, await readGitBytes(root, ['cat-file', 'blob', blob]))
  }

  return { file, copy }
}

export { copyOf, findShown, sourceOf }
export type { Shown }
