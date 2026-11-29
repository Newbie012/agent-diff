import { spawn } from 'node:child_process'
import { once } from 'node:events'

import { READ_ONLY_GIT } from './git-env.server.ts'

const readHead = async (root: string) => {
  const child = spawn('git', ['-C', root, 'rev-parse', 'HEAD'], {
    env: READ_ONLY_GIT,
    stdio: ['ignore', 'pipe', 'ignore'],
  })

  const chunks: Buffer[] = []

  child.stdout.on('data', (chunk: Buffer) => {
    chunks.push(chunk)
  })

  const closed: unknown[] = await once(child, 'close')

  if (closed[0] !== 0) {
    throw new Error(`git rev-parse failed in ${root}`)
  }

  return Buffer.concat(chunks).toString('utf8').trim()
}

export { readHead }
