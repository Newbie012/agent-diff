import { execFileSync } from 'node:child_process'
import path from 'node:path'

import type { CodeBlock, Pane, Segment } from './deck-schema.ts'
import { diffSection, withContext, withGaps } from './diff-rows.ts'
import type { FileDiff, Header, Numbered, Repo, Resolved } from './diff-types.ts'
import { READ_ONLY_GIT } from './git-env.server.ts'
import {
  numberMatched,
  numberProposed,
  splitMarkedFiles,
  splitSegments,
  trimBody,
} from './segments.ts'

const MAX_BUFFER = 67_108_864

const fileCache = new Map<string, string[] | null>()

const getFileLines = (root: string, sha: string, file: string) => {
  try {
    return execFileSync('git', ['-C', root, 'show', `${sha}:${file}`], {
      encoding: 'utf8',
      maxBuffer: MAX_BUFFER,
      env: READ_ONLY_GIT,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).split('\n')
  } catch {
    return null
  }
}

const readFile = (repo: Repo, sha: string | null, file: string) => {
  if (sha === null) {
    return null
  }

  const key = `${repo.root}\0${sha}\0${file}`

  if (!fileCache.has(key)) {
    fileCache.set(key, getFileLines(repo.root, sha, file))
  }

  return fileCache.get(key) ?? null
}

interface SideOptions {
  proposed: boolean
  report: string[]
}

const numberBody = (repo: Repo, segment: Segment, options: SideOptions & { body: string[] }) => {
  const { body } = options
  const fileLines = readFile(repo, segment.sha, segment.path)

  if (options.proposed) {
    return numberProposed(body, segment, { fileLines, report: options.report })
  }

  if (typeof segment.at === 'number' && segment.at !== 0) {
    const { at } = segment

    return body.map((line, offset): Numbered => [at + offset, line])
  }

  if (!fileLines) {
    throw new Error(`missing file ${segment.sha}:${segment.path}`)
  }

  return numberMatched(body, { fileLines, path: segment.path, report: options.report })
}

const resolve = (
  repo: Repo,
  segment: Segment,
  options: SideOptions & { lines: string[] },
): Resolved => {
  const root = repo.worktrees[segment.sha] ?? repo.root
  const exists = readFile(repo, segment.sha, segment.path) !== null

  const header: Header = {
    path: segment.path,
    sha: segment.sha,
    proposed: options.proposed,
    abs: exists ? path.join(root, segment.path) : null,
    root,
  }

  return [header, numberBody(repo, segment, { ...options, body: trimBody(options.lines, segment) })]
}

type Picked = readonly [Header, Numbered[][]] | null

const getSections = (
  oldParts: Numbered[][],
  newParts: Numbered[][],
): (readonly [Numbered[], Numbered[]])[] =>
  oldParts.length === newParts.length
    ? oldParts.map((part, index) => [part, newParts[index] ?? []])
    : [[oldParts.flat(), newParts.flat()]]

const diffFile = (repo: Repo, file: string, sides: { before: Picked; after: Picked }): FileDiff => {
  const oldHeader = sides.before?.[0] ?? null
  const newHeader = sides.after?.[0] ?? null

  const changed = getSections(sides.before?.[1] ?? [], sides.after?.[1] ?? []).flatMap(
    ([oldRows, newRows]) => diffSection(oldRows, newRows),
  )

  const source = oldHeader ?? newHeader
  const lines = (source ? readFile(repo, source.sha, source.path) : null) ?? []
  const isProposed = newHeader?.proposed ?? false
  const isLive = newHeader !== null && !isProposed

  return {
    path: file,
    oldSha: oldHeader?.sha ?? null,
    newSha: newHeader?.sha ?? null,
    proposed: isProposed,
    oldAbs: oldHeader?.abs ?? null,
    oldRoot: oldHeader?.root ?? null,
    newAbs: isLive ? newHeader.abs : null,
    newRoot: isLive ? newHeader.root : null,
    isNew: newHeader?.sha !== null && newHeader?.abs === null && oldHeader === null,
    source: lines,
    rows: withGaps(withContext({ rows: changed, lines, hasOld: oldHeader !== null })),
  }
}

const pick = (resolved: readonly Resolved[], file: string): Picked => {
  const matched = resolved.filter(([header]) => header.path === file)
  const [first] = matched

  return first ? [first[0], matched.map(([, rows]) => rows)] : null
}

const toLines = (text: string) => text.replace(/^\n+/u, '').trimEnd().split('\n')

const resolveUnplaced = (repo: Repo, pane: Pane): Resolved[] =>
  splitMarkedFiles(toLines(pane.text)).map((file) => [
    { path: file.path, sha: null, proposed: pane.proposed, abs: null, root: repo.root },
    file.lines.map((line): Numbered => [null, line]),
  ])

const resolvePane = (repo: Repo, pane: Pane, report: string[]) => {
  if (pane.segments.length === 0) {
    return resolveUnplaced(repo, pane)
  }

  const parts = splitSegments(toLines(pane.text), pane.segments)

  return pane.segments.map((segment, index) =>
    resolve(repo, segment, { lines: parts[index] ?? [], proposed: pane.proposed, report }),
  )
}

const getCodeDiff = (repo: Repo, block: CodeBlock, report: string[] = []) => {
  const before = resolvePane(repo, block.before, report)
  const after = resolvePane(repo, block.after, report)
  const order = [...new Set([...before, ...after].map(([header]) => header.path))]

  return order.map((file) =>
    diffFile(repo, file, { before: pick(before, file), after: pick(after, file) }),
  )
}

export { getCodeDiff, readFile }
