import { execFileSync } from 'node:child_process'
import { accessSync, constants } from 'node:fs'
import { delimiter, join } from 'node:path'

/**
 * The oldest adiff the page runs. The page draws what adiff decides. Before 0.1.0-alpha.237 adiff
 * refuses `comment send --base` and `branch search --changed`, so a comment on a review with its own
 * base and every search would fail; before 0.1.0-alpha.203 adiff does not say which rows a layer keeps in place as quiet lines, so the page would fold them;
 * before 0.1.0-alpha.200 it does not answer the mark on each line or how many settled threads a
 * file and a line hold, and rewrites the branch's state without what newer versions keep there.
 */
const OLDEST = '0.1.0-alpha.237'

/** How long a refusal stands before the version is read again, so an update takes effect. */
const RECHECK_MS = 30_000

/** The parts of a version to compare in order: 0.1.0-alpha.195 is [0, 1, 0, 195]. */
const partsOf = (version: string) => (version.match(/\d+/gu) ?? []).map(Number)

const isOlder = (version: string, than: string) => {
  const mine = partsOf(version)
  const theirs = partsOf(than)
  const at = mine.findIndex((part, index) => part !== (theirs[index] ?? 0))

  // 0.1.0 comes after 0.1.0-alpha.195: only a prerelease is older than a longer version.
  return at === -1
    ? mine.length < theirs.length && version.includes('-')
    : (mine[at] ?? 0) < (theirs[at] ?? 0)
}

/** Where a bare command name resolves on PATH, as the spawn will find it. */
const resolve = (bin: string) => {
  if (bin.includes('/')) {
    return bin
  }

  const found = (process.env['PATH'] ?? '').split(delimiter).find((dir) => {
    try {
      accessSync(join(dir, bin), constants.X_OK)

      return true
    } catch {
      return false
    }
  })

  return found === undefined ? bin : join(found, bin)
}

const readVersion = (command: string[]) => {
  const [bin = 'adiff', ...lead] = command

  try {
    return execFileSync(bin, [...lead, '--version'], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
  } catch {
    return null
  }
}

const checked: { at: number; refusal: string | null } = { at: -Infinity, refusal: null }

const refusalFor = (command: string[]) => {
  const version = readVersion(command)

  return version !== null && isOlder(version, OLDEST)
    ? `${resolve(command[0] ?? 'adiff')} is adiff ${version}; the page needs ${OLDEST} or later. Install the newest release, or point ADIFF_BIN at it.`
    : null
}

/**
 * Why the page will not run this adiff, else null: read once, and again every 30 seconds while
 * it refuses. An adiff whose version cannot be read is left to fail on its own. The refusal is
 * the error every review call answers with, so the page shows it.
 */
const getRefusal = (command: string[]) => {
  const isSettled = checked.refusal === null && checked.at > -Infinity

  if (isSettled || Date.now() - checked.at < RECHECK_MS) {
    return checked.refusal
  }

  checked.at = Date.now()
  checked.refusal = refusalFor(command)

  return checked.refusal
}

export { getRefusal, isOlder }
