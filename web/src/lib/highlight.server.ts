import Prism from 'prismjs'
import loadLanguages from 'prismjs/components/index.js'

import type { FileDiff, Row } from './diff-types.ts'
import type { RenderedFile, RenderedRow } from './view-types.ts'

const SUFFIX_LINES = 60
const OPS = { ' ': 'ctx', '-': 'del', '+': 'add' } as const

/**
 * The grammar each file is read with, by its extension, or by its whole name for files that have
 * none. A file in no language here shows plain, never another language's colours: tokenized as
 * TSX, SQL kept its strings and lost its keywords and comments.
 */
const BY_EXTENSION: Record<string, string> = {
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  json: 'json',
  jsonc: 'json',
  css: 'css',
  scss: 'scss',
  html: 'markup',
  svg: 'markup',
  xml: 'markup',
  vue: 'markup',
  sql: 'sql',
  psql: 'sql',
  py: 'python',
  go: 'go',
  rs: 'rust',
  rb: 'ruby',
  java: 'java',
  kt: 'kotlin',
  swift: 'swift',
  cc: 'cpp',
  cpp: 'cpp',
  hpp: 'cpp',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'toml',
  ini: 'ini',
  md: 'markdown',
  mdx: 'markdown',
  graphql: 'graphql',
  gql: 'graphql',
  tf: 'hcl',
  hcl: 'hcl',
  diff: 'diff',
  patch: 'diff',
}

/** One-letter extensions, kept apart from the table, whose keys must be longer. */
const SHORT = new Map([
  ['c', 'c'],
  ['h', 'c'],
])

const BY_NAME: Record<string, string> = {
  Dockerfile: 'docker',
  Makefile: 'makefile',
  '.env': 'bash',
}

loadLanguages([
  ...new Set([...Object.values(BY_EXTENSION), ...SHORT.values(), ...Object.values(BY_NAME)]),
])

const getLanguage = (file: string) => {
  const name = file.slice(file.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')

  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''

  return BY_NAME[name] ?? BY_EXTENSION[extension] ?? SHORT.get(extension)
}

const escapeHtml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

const getGrammar = (file: string) => {
  const language = getLanguage(file)

  return language === undefined ? undefined : Prism.languages[language]
}

/** A fence's language as written (`ts`, `sql`, `shell`): an extension we know, else Prism's own name or alias. */
const getFenceGrammar = (name: string) => {
  const language = name.trim().toLowerCase()

  return Prism.languages[BY_EXTENSION[language] ?? SHORT.get(language) ?? language]
}

/**
 * Prism's markdown grammar only marks a fence's code; Prism colours it in a hook that runs when it
 * writes HTML, which this file does itself. So the code is tokenized here, in the fence's language.
 */
const findPart = (parts: (string | Prism.Token)[], type: string) =>
  parts.find((part): part is Prism.Token => typeof part !== 'string' && part.type === type)

const embedFence = (token: Prism.Token) => {
  if (token.type !== 'code' || !Array.isArray(token.content)) {
    return
  }

  const named = findPart(token.content, 'code-language')?.content
  const grammar = typeof named === 'string' ? getFenceGrammar(named) : undefined
  const block = findPart(token.content, 'code-block')

  if (grammar !== undefined && block !== undefined && typeof block.content === 'string') {
    block.content = Prism.tokenize(block.content, grammar)
  }
}

const getAliases = (alias: unknown) => [alias].flat().filter((name) => typeof name === 'string')

const emit = (output: string[], token: string | Prism.Token, classes: string[]) => {
  if (typeof token === 'string') {
    token.split('\n').forEach((piece, index) => {
      if (index > 0) {
        output.push('')
      }

      const html =
        classes.length > 0
          ? `<span class="${classes.join(' ')}">${escapeHtml(piece)}</span>`
          : escapeHtml(piece)

      output.splice(-1, 1, `${output.at(-1) ?? ''}${piece ? html : ''}`)
    })

    return
  }

  embedFence(token)

  const next = ['token', token.type, ...getAliases(token.alias)]
  const content = Array.isArray(token.content) ? token.content : [token.content]

  content.forEach((child) => {
    emit(output, child, next)
  })
}

const tokenizeLines = (lines: string[], grammar: Prism.Grammar | undefined) => {
  if (!grammar) {
    return null
  }

  const output = ['']

  Prism.tokenize(lines.join('\n'), grammar).forEach((token) => {
    emit(output, token, [])
  })

  return output
}

const highlightLines = (lines: string[], file: string) => tokenizeLines(lines, getGrammar(file))

const highlightTypeScript = (lines: string[]) => {
  const highlighted = tokenizeLines(lines, Prism.languages['typescript'])

  return lines.map((line, index) => highlighted?.[index] ?? escapeHtml(line))
}

const splitHunks = (rows: Row[]) =>
  rows.reduce<Row[][]>(
    (hunks, row) => {
      if (row[0] === '~') {
        hunks.push([])

        return hunks
      }

      hunks.at(-1)?.push(row)

      return hunks
    },
    [[]],
  )

const getSide = (
  hunk: Row[],
  { source, file, op }: { source: string[]; file: string; op: '-' | '+' },
) => {
  const base =
    hunk.find((row) => row[1] !== null)?.[1] ?? hunk.find((row) => row[2] !== null)?.[2] ?? 1

  const end = hunk.findLast((row) => row[1] !== null)?.[1] ?? base - 1
  const prefix = source.slice(0, Math.max(0, base - 1))
  const lines = hunk.filter((row) => row[0] !== op).map((row) => row[3])

  const highlighted = highlightLines(
    [...prefix, ...lines, ...source.slice(end, end + SUFFIX_LINES)],
    file,
  )

  return lines.map((line, index) => highlighted?.[prefix.length + index] ?? escapeHtml(line))
}

const toRendered = (diff: FileDiff): RenderedFile => {
  const hunks = splitHunks(diff.rows)
  const context = { source: diff.source, file: diff.path }
  const oldHtml = hunks.flatMap((hunk) => getSide(hunk, { ...context, op: '+' }))
  const newHtml = hunks.flatMap((hunk) => getSide(hunk, { ...context, op: '-' }))
  const cursor = { old: 0, new: 0 }

  const rows = diff.rows.map(([op, old, next, code]): RenderedRow => {
    if (op === '~') {
      return { op: 'gap', old: null, new: null, code: '', html: '' }
    }

    const html = op === '-' ? oldHtml[cursor.old] : newHtml[cursor.new]

    cursor.old += op === '+' ? 0 : 1
    cursor.new += op === '-' ? 0 : 1

    return {
      op: OPS[op],
      old,
      new: next,
      code,
      html: html ?? escapeHtml(code),
    }
  })

  return {
    path: diff.path,
    oldSha: diff.oldSha,
    newSha: diff.newSha,
    proposed: diff.proposed,
    isNew: diff.isNew,
    rows,
  }
}

export { highlightTypeScript, toRendered }
