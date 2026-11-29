import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Address } from './adiff.server.ts'
import type { Row } from './diff-types.ts'
import { toRendered } from './highlight.server.ts'
import type { ThreadCode, ThreadCodeAsk } from './thread-code.ts'
import { getRealWorktree, git } from './worktree.server.ts'

/** The most rows a card draws, so a long change never pushes the thread off the screen. */
const MOST_ROWS = 6

/** Of those, the most of your old lines it keeps before what replaced them. */
const MOST_OLD = 3

const toLines = (text: string) => {
  const lines = text.split('\n')

  return lines.at(-1) === '' ? lines.slice(0, -1) : lines
}

const run = (worktree: string, args: string[]) => {
  try {
    return git(worktree, args).toString()
  } catch {
    return null
  }
}

/** The branch's commit when the comment was written, the code the reviewer was reading. */
const getCommitAt = (worktree: string, at: string) => {
  if (at === '') {
    return null
  }

  const sha = run(worktree, ['rev-list', '-1', `--before=${at}`, 'HEAD'])?.trim() ?? ''

  return sha === '' ? null : sha
}

const readAt = (worktree: string, commit: string, file: string) => {
  const text = run(worktree, ['show', `${commit}:${file}`])

  return text === null ? null : toLines(text)
}

const readNow = (worktree: string, file: string) => {
  try {
    return toLines(readFileSync(join(worktree, file), 'utf8'))
  } catch {
    return null
  }
}

const isAt = (lines: readonly string[], at: number, wanted: readonly string[]) =>
  wanted.every((line, index) => lines[at + index] === line)

/**
 * Where the commented lines were in the file as it was: at their own line numbers when the text
 * still matches there, else at the match nearest them.
 */
const findOld = (lines: readonly string[], ask: ThreadCodeAsk) => {
  const wanted = toLines(ask.snippet)
  const length = Math.max(1, ask.end - ask.start + 1)

  if (wanted.length === 0) {
    return { start: ask.start, end: ask.end }
  }

  if (isAt(lines, ask.start - 1, wanted)) {
    return { start: ask.start, end: ask.start + wanted.length - 1 }
  }

  const found = lines
    .map((_, index) => index)
    .filter((index) => isAt(lines, index, wanted))
    .toSorted((first, second) => Math.abs(first + 1 - ask.start) - Math.abs(second + 1 - ask.start))
    .at(0)

  return found === undefined
    ? null
    : { start: found + 1, end: found + Math.max(length, wanted.length) }
}

const HUNK_HEAD = /^@@ -(?<old>\d+)(?:,\d+)? \+(?<new>\d+)(?:,\d+)? @@/u

const MARKS: ReadonlySet<string> = new Set([' ', '-', '+'])

/** The patch's hunks, each its head line and the lines under it. */
const splitPatch = (patch: string) =>
  patch.split('\n').reduce<string[][]>((hunks, line) => {
    if (HUNK_HEAD.test(line)) {
      hunks.push([line])
    } else {
      hunks.at(-1)?.push(line)
    }

    return hunks
  }, [])

const countBefore = (lines: readonly string[], index: number, skipped: string) =>
  lines.slice(0, index).filter((line) => !line.startsWith(skipped)).length

/** One hunk's rows, each with its old and new line number, counted from the hunk's head. */
const numberHunk = ([head = '', ...rest]: readonly string[]): Row[] => {
  const groups = HUNK_HEAD.exec(head)?.groups
  const oldStart = Number(groups?.['old'] ?? 0)
  const newStart = Number(groups?.['new'] ?? 0)
  const lines = rest.filter((line) => MARKS.has(line.slice(0, 1)))

  return lines.map((line, index): Row => {
    const old = oldStart + countBefore(lines, index, '+')
    const next = newStart + countBefore(lines, index, '-')
    const text = line.slice(1)

    if (line.startsWith('-')) {
      return ['-', old, null, text]
    }

    return line.startsWith('+') ? ['+', null, next, text] : [' ', old, next, text]
  })
}

/** `git diff`'s hunks for one file, each a run of rows with their old and new line numbers. */
const parseHunks = (patch: string) => splitPatch(patch).map((hunk) => numberHunk(hunk))

const isIn = (line: number | null, range: { start: number; end: number }) =>
  line !== null && line >= range.start && line <= range.end

/** The rows that changed the commented lines: your old lines, then what replaced them. */
const pickChange = (hunk: Row[], range: { start: number; end: number }) => {
  const first = hunk.findIndex((row) => row[0] === '-' && isIn(row[1], range))

  if (first === -1) {
    return null
  }

  const rest = hunk.slice(first)
  const after = rest.findIndex((row, index) => index > 0 && row[0] === ' ')
  const change = after === -1 ? rest : rest.slice(0, after)
  const removed = change.filter((row) => row[0] === '-')
  const added = change.filter((row) => row[0] === '+')
  const keptOld = Math.min(removed.length, added.length === 0 ? MOST_ROWS : MOST_OLD)

  return [...removed.slice(0, keptOld), ...added.slice(0, MOST_ROWS - keptOld)]
}

const toCode = (
  rows: Row[],
  {
    file,
    source,
    said,
    range,
  }: {
    file: string
    source: string[]
    said: ThreadCode['said']
    range: { start: number; end: number }
  },
): ThreadCode => {
  const rendered = toRendered({
    path: file,
    oldSha: null,
    newSha: null,
    proposed: false,
    oldAbs: null,
    oldRoot: null,
    newAbs: null,
    newRoot: null,
    isNew: false,
    source,
    rows,
  })

  return {
    said,
    rows: rendered.rows,
    marked: rows.map((row) => (said === 'now' ? isIn(row[2], range) : isIn(row[1], range))),
  }
}

/** The lines a thread is on, as they are in the worktree now. */
const getNow = (worktree: string, ask: ThreadCodeAsk): ThreadCode | null => {
  const lines = readNow(worktree, ask.file)

  if (lines === null) {
    return null
  }

  const range = { start: ask.start, end: Math.min(ask.end, ask.start + MOST_ROWS - 1) }

  const rows = lines
    .slice(range.start - 1, range.end)
    .map((text, index): Row => [' ', range.start + index, range.start + index, text])

  return rows.length === 0
    ? null
    : toCode(rows, { file: ask.file, source: lines, said: 'now', range })
}

/** Your old lines alone, when what replaced them cannot be found. */
const getBefore = (ask: ThreadCodeAsk): ThreadCode | null => {
  const rows = toLines(ask.snippet)
    .slice(0, MOST_ROWS)
    .map((text, index): Row => ['-', ask.start + index, null, text])

  return rows.length === 0
    ? null
    : toCode(rows, {
        file: ask.file,
        source: toLines(ask.snippet),
        said: 'before',
        range: { start: ask.start, end: ask.start + rows.length - 1 },
      })
}

/** What changed under the thread since it was written: the commit then, against the worktree now. */
const getChanged = (worktree: string, ask: ThreadCodeAsk): ThreadCode | null => {
  const commit = getCommitAt(worktree, ask.at)
  const then = commit === null ? null : readAt(worktree, commit, ask.file)
  const range = then === null ? null : findOld(then, ask)

  if (commit === null || then === null || range === null) {
    return null
  }

  const patch = run(worktree, [
    'diff',
    '--no-color',
    '--no-ext-diff',
    '-U3',
    commit,
    '--',
    ask.file,
  ])

  const [rows] = parseHunks(patch ?? '').flatMap((hunk) => {
    const change = pickChange(hunk, range)

    return change === null ? [] : [change]
  })

  return rows === undefined
    ? null
    : toCode(rows, { file: ask.file, source: then, said: 'changed', range })
}

const getOne = (worktree: string, ask: ThreadCodeAsk) => {
  if (ask.file === '') {
    return null
  }

  if (!ask.isMovedPast && !ask.isOutdated) {
    return getNow(worktree, ask)
  }

  return getChanged(worktree, ask) ?? (ask.isMovedPast ? getBefore(ask) : getNow(worktree, ask))
}

/** Each thread's code, by its id; a thread with no code to show is left out. */
const getThreadCode = (address: Address, asks: readonly ThreadCodeAsk[]) => {
  const worktree = getRealWorktree(address)

  if (worktree === null) {
    return {}
  }

  return Object.fromEntries(
    asks.flatMap((ask) => {
      const code = getOne(worktree, ask)

      return code === null ? [] : [[ask.id, code] as const]
    }),
  )
}

export { getThreadCode }
