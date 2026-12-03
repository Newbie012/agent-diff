import { spawn } from 'node:child_process'
import { once } from 'node:events'

import { READ_ONLY_GIT } from './git-env.server.ts'

/**
 * One git that reads, run without stopping the server: the page's server is one thread, and a
 * git it waits on holds every other review's request until it ends. Its output as git wrote it.
 */
const readGitBytes = async (root: string, args: readonly string[]) => {
  const child = spawn('git', ['-C', root, ...args], {
    env: READ_ONLY_GIT,
    stdio: ['ignore', 'pipe', 'ignore'],
  })

  const chunks: Buffer[] = []

  child.stdout.on('data', (chunk: Buffer) => {
    chunks.push(chunk)
  })

  const closed: unknown[] = await once(child, 'close')

  if (closed[0] !== 0) {
    throw new Error(`git ${args[0] ?? ''} failed in ${root}`)
  }

  return Buffer.concat(chunks)
}

const readGit = async (root: string, args: readonly string[]) => {
  const bytes = await readGitBytes(root, args)

  return bytes.toString('utf8').trim()
}

const readHead = (root: string) => readGit(root, ['rev-parse', 'HEAD'])

export { readGit, readGitBytes, readHead }
