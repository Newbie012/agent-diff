import path from 'node:path'

import type { RecordingBlock } from './deck-schema.ts'
import { getTestSource } from './test-source.server.ts'
import { getVideoSeconds } from './video-duration.server.ts'
import type { RenderedRecording } from './view-types.ts'

const getMediaSeconds = (dir: string, video: string) => {
  const file = path.resolve(dir, video)

  return file.startsWith(path.join(dir, 'media', path.sep)) ? getVideoSeconds(file) : null
}

const toRecording = (block: RecordingBlock, repo: string, dir: string): RenderedRecording => {
  const worktree = block.worktree ?? repo

  return {
    ...block,
    worktree,
    poster: block.poster,
    seconds: getMediaSeconds(dir, block.video),
    source: getTestSource(worktree, block.file, block.title),
  }
}

export { toRecording }
