import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { getDeckDir } from './deck-files.server.ts'

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
}

const readDeckFile = (deck: string, file: string) => {
  const root = path.join(getDeckDir(deck), 'media')
  const full = path.resolve(getDeckDir(deck), file)
  const type = TYPES[path.extname(full).toLowerCase()]

  if (
    type === undefined ||
    !full.startsWith(`${root}${path.sep}`) ||
    !existsSync(full) ||
    !statSync(full).isFile()
  ) {
    return null
  }

  return { bytes: readFileSync(full), type }
}

export { readDeckFile }
