import type { Segment } from './deck-schema.ts'
import type { Numbered } from './diff-types.ts'
import { find, isBlank, norm } from './line-match.ts'

const START_PREFIX = 40
const LABEL_PREFIX = 20
const NEARBY = 4
const SHORT_LINE = 3
const REPORT_PREFIX = 70
const FILE_LABEL = /^\s*(?:\/\*.*\*\/|\/\/\s*\S+)\s*$/u

interface MatchState {
  numbered: Numbered[]
  cursor: number
  previous: number | null
}

interface MatchContext {
  fileLines: string[]
  path: string
  report: string[]
}

const getBound = (lines: string[], segment: Segment, cursor: number) => {
  if (segment.start === null || segment.start === undefined) {
    return cursor
  }

  const prefix = segment.start.trim().slice(0, START_PREFIX)
  const found = lines.findIndex((line, index) => index >= cursor && line.trim().startsWith(prefix))

  if (found === -1) {
    throw new Error(`segment start not found: ${segment.start}`)
  }

  return found
}

const splitSegments = (lines: string[], segments: readonly Segment[]) => {
  const bounds = segments.reduce<number[]>(
    (found, segment, position) => [
      ...found,
      position === 0 ? 0 : getBound(lines, segment, found.at(-1) ?? 0),
    ],
    [],
  )

  return segments.map((_, index) => lines.slice(bounds[index], bounds[index + 1] ?? lines.length))
}

const startsWithLabel = (first: string | undefined, segment: Segment) =>
  first !== undefined &&
  typeof segment.start === 'string' &&
  segment.start !== '' &&
  FILE_LABEL.test(first) &&
  first.trim().startsWith(segment.start.trim().slice(0, LABEL_PREFIX))

const trimBlank = (lines: string[]) => {
  const first = lines.findIndex((line) => !isBlank(line))
  const last = lines.findLastIndex((line) => !isBlank(line))

  return first === -1 ? [] : lines.slice(first, last + 1)
}

const trimBody = (lines: string[], segment: Segment) =>
  trimBlank(startsWithLabel(lines[0], segment) ? lines.slice(1) : lines)

interface MarkedFile {
  path: string
  lines: string[]
}

const getLabelName = (line: string) =>
  FILE_LABEL.test(line)
    ? line
        .trim()
        .replaceAll(/^\/\*|\*\/$|^\/\//gu, '')
        .trim()
    : null

const addMarkedLine = (files: MarkedFile[], line: string) => {
  const name = getLabelName(line)
  const current = files.at(-1)

  if (name !== null) {
    return [...files, { path: name, lines: [] }]
  }

  if (current === undefined) {
    return [{ path: '', lines: [line] }]
  }

  current.lines.push(line)

  return files
}

const splitMarkedFiles = (lines: string[]) =>
  lines
    .reduce<MarkedFile[]>((files, line) => addMarkedLine(files, line), [])
    .map((file) => ({ path: file.path, lines: trimBlank(file.lines) }))
    .filter((file) => file.lines.length > 0)

const getIndent = (line: string) => line.length - line.trimStart().length

const reindent = (line: string, shift: number) => {
  if (isBlank(line)) {
    return line
  }

  if (shift >= 0) {
    return ' '.repeat(shift) + line
  }

  return line.slice(Math.min(-shift, getIndent(line)))
}

const getProposedStart = (segment: Segment, fileLines: string[] | null, report: string[]) => {
  const anchor = segment.anchor ?? ''

  if (!fileLines || anchor === '') {
    return 1
  }

  const found = find(fileLines, anchor)

  if (found === null) {
    report.push(`anchor not found: ${segment.path} ${anchor}`)

    return 1
  }

  return found + 1
}

const numberProposed = (
  body: string[],
  segment: Segment,
  { fileLines, report }: { fileLines: string[] | null; report: string[] },
) => {
  const start = getProposedStart(segment, fileLines, report)
  const first = body.find((line) => !isBlank(line)) ?? ''
  const hasAnchor = fileLines !== null && (segment.anchor ?? '') !== '' && start <= fileLines.length
  const shift = hasAnchor ? getIndent(fileLines[start - 1] ?? '') - getIndent(first) : 0

  return body.map((line, offset): Numbered => [start + offset, reindent(line, shift)])
}

const findMatched = (fileLines: string[], line: string, state: MatchState) => {
  const isShort = norm(line).length <= SHORT_LINE

  if (isShort && state.previous !== null) {
    return find(fileLines.slice(0, state.previous + NEARBY), line, state.previous + 1)
  }

  if (isShort) {
    return null
  }

  return find(fileLines, line, state.cursor) ?? find(fileLines, line, 0)
}

const matchBlank = (state: MatchState, fileLines: string[], line: string): MatchState => {
  const next = state.previous === null ? null : state.previous + 1

  if (next !== null && next < fileLines.length && isBlank(fileLines[next] ?? '')) {
    return { ...state, previous: next, numbered: [...state.numbered, [next + 1, line]] }
  }

  return { ...state, numbered: [...state.numbered, [null, line]] }
}

const matchText = (state: MatchState, context: MatchContext, line: string): MatchState => {
  const found = findMatched(context.fileLines, line, state)

  if (found === null) {
    context.report.push(`unmatched ${context.path}: ${line.trim().slice(0, REPORT_PREFIX)}`)

    return { ...state, numbered: [...state.numbered, [null, line]] }
  }

  return {
    numbered: [...state.numbered, [found + 1, context.fileLines[found] ?? '']],
    previous: found,
    cursor: found + 1,
  }
}

const numberMatched = (body: string[], context: MatchContext) =>
  body.reduce<MatchState>(
    (state, line) =>
      isBlank(line) ? matchBlank(state, context.fileLines, line) : matchText(state, context, line),
    { numbered: [], cursor: 0, previous: null },
  ).numbered

export { numberMatched, numberProposed, splitMarkedFiles, splitSegments, trimBody }
export type { MatchContext }
