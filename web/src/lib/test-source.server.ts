import { readFileSync } from 'node:fs'
import path from 'node:path'

import { highlightTypeScript } from './highlight.server.ts'
import type { RenderedRow, RenderedSource } from './view-types.ts'

interface Call {
  kind: 'describe' | 'test'
  title: string
  start: number
  end: number
}

const CALL =
  /(?<![\w$.])test(?<describe>\.describe)?(?:\.(?:only|skip|fixme|serial|parallel))*\s*\(/gu

const TITLE = /^\s*(?<quote>['"`])(?<text>(?:\\.|(?!\k<quote>)[^\\])*)\k<quote>/u
const INDENT = /^[ \t]*/u

interface Mask {
  source: string
  chars: string[]
  expressions: number[]
}

const ESCAPE = '\\'
const LINE_COMMENT = '//'
const BLOCK_COMMENT = '/*'
const BLOCK_COMMENT_END = '*/'
const EXPRESSION = '${'

const getStride = (source: string, index: number) =>
  source[index] === ESCAPE ? ESCAPE.length + 1 : 1

const findQuoteEnd = (source: string, from: number, quote: string) => {
  let index = from

  while (index < source.length && source[index] !== quote && source[index] !== '\n') {
    index += getStride(source, index)
  }

  return Math.min(index + 1, source.length)
}

const findTemplateEnd = (source: string, from: number) => {
  let index = from

  while (index < source.length && source[index] !== '`' && !source.startsWith(EXPRESSION, index)) {
    index += getStride(source, index)
  }

  return Math.min(index, source.length)
}

const findCommentEnd = (source: string, from: number) => {
  const isLine = source.startsWith(LINE_COMMENT, from)
  const end = source.indexOf(isLine ? '\n' : BLOCK_COMMENT_END, from + BLOCK_COMMENT.length)

  if (end === -1) {
    return source.length
  }

  return isLine ? end : end + BLOCK_COMMENT_END.length
}

const findLiteralEnd = (source: string, index: number) => {
  const char = source[index]

  if (source.startsWith(LINE_COMMENT, index) || source.startsWith(BLOCK_COMMENT, index)) {
    return findCommentEnd(source, index)
  }

  return char === "'" || char === '"' ? findQuoteEnd(source, index + 1, char) : null
}

const hide = (mask: Mask, from: number, to: number) => {
  const blanked = mask.source.slice(from, to).replaceAll(/[^\n]/gu, ' ')

  mask.chars.splice(from, to - from, ...blanked.split(''))
}

const skipTemplate = (mask: Mask, from: number) => {
  const end = findTemplateEnd(mask.source, from)
  const isExpression = mask.source.startsWith(EXPRESSION, end)
  const next = Math.min(end + (isExpression ? EXPRESSION.length : 1), mask.source.length)

  hide(mask, from - 1, next)

  if (isExpression) {
    mask.expressions.push(0)
  }

  return next
}

const stepExpression = (mask: Mask, index: number) => {
  const char = mask.source[index]
  const depth = mask.expressions.pop()

  if (depth === undefined) {
    return index + 1
  }

  if (char === '}' && depth === 0) {
    return skipTemplate(mask, index + 1)
  }

  mask.expressions.push(depth + (char === '{' ? 1 : 0) - (char === '}' ? 1 : 0))

  return index + 1
}

const step = (mask: Mask, index: number) => {
  const end = findLiteralEnd(mask.source, index)

  if (end !== null) {
    hide(mask, index, end)

    return end
  }

  return mask.source[index] === '`' ? skipTemplate(mask, index + 1) : stepExpression(mask, index)
}

const maskSource = (source: string) => {
  const mask: Mask = { source, chars: source.split(''), expressions: [] }
  let index = 0

  while (index < source.length) {
    index = step(mask, index)
  }

  return mask.chars.join('')
}

const findClose = (masked: string, open: number) => {
  let depth = 0
  let index = open

  while (index < masked.length) {
    depth += masked[index] === '(' ? 1 : 0
    depth -= masked[index] === ')' ? 1 : 0

    if (depth === 0) {
      return index
    }

    index += 1
  }

  return -1
}

const readTitle = (source: string, from: number) =>
  TITLE.exec(source.slice(from))?.groups?.['text']?.replaceAll(/\\(?<char>.)/gu, '$<char>')

const findCalls = (source: string) => {
  const masked = maskSource(source)

  return [...masked.matchAll(CALL)].flatMap((match): Call[] => {
    const open = match.index + match[0].length - 1
    const title = readTitle(source, open + 1)
    const end = findClose(masked, open)

    if (title === undefined || end === -1) {
      return []
    }

    const kind = match.groups?.['describe'] === undefined ? 'test' : 'describe'

    return [{ kind, title, start: match.index, end }]
  })
}

const isInside = (outer: Call, inner: Call) => inner.start > outer.start && inner.end < outer.end

const findTest = (calls: Call[], title: string) => {
  const tests = calls.filter((call) => call.kind === 'test')

  return tests.flatMap((test) => {
    const describe = calls.findLast((call) => call.kind === 'describe' && isInside(call, test))
    const full = describe ? `${describe.title} ${test.title}` : test.title

    if (full !== title) {
      return []
    }

    const isAlone =
      describe !== undefined && tests.filter((other) => isInside(describe, other)).length === 1

    return [isAlone ? describe : test]
  })[0]
}

const getLineAt = (source: string, offset: number) => source.slice(0, offset).split('\n').length

const getIndent = (line: string) => INDENT.exec(line)?.[0].length ?? 0

const dedent = (lines: string[]) => {
  const indent = Math.min(
    ...lines.filter((line) => line.trim() !== '').map((line) => getIndent(line)),
  )

  return lines.map((line) => line.slice(Math.min(indent, getIndent(line))))
}

const extractTest = (source: string, title: string) => {
  const found = findTest(findCalls(source), title)

  if (found === undefined) {
    return null
  }

  const start = getLineAt(source, found.start)
  const end = getLineAt(source, found.end)

  return { start, lines: source.split('\n').slice(start - 1, end) }
}

const toRows = (start: number, lines: string[]): RenderedRow[] => {
  const html = highlightTypeScript(dedent(lines))

  return lines.map((code, index) => ({
    op: 'ctx',
    old: null,
    new: start + index,
    code,
    html: html[index] ?? '',
  }))
}

const getTestSource = (repo: string, file: string, title: string): RenderedSource | null => {
  try {
    const found = extractTest(readFileSync(path.join(repo, file), 'utf8'), title)

    if (found === null) {
      return null
    }

    return { path: file, start: found.start, rows: toRows(found.start, found.lines) }
  } catch {
    return null
  }
}

export { getTestSource }
