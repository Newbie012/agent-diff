import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'

import { readHead } from './git-head.server.ts'
import { highlightTypeScript } from './highlight.server.ts'
import { getDefinition, getQuickInfo } from './quick-info.server.ts'
import { findReviewAddress } from './review-link.server.ts'
import { copyOf, findShown, sourceOf } from './shown-version.server.ts'
import type { Shown } from './shown-version.server.ts'
import type { Asked } from './tsserver.server.ts'
import { isTypedPath } from './type-hover.ts'
import type { TypeHover, TypeHoverRequest } from './type-hover.ts'
import { getWorktree } from './worktree.server.ts'

const LOOKUP_MS = 5000
const HOVERS_KEPT = 2000
const PLACE_MS = 30_000
const HEAD_MS = 5000
const CONFIG = /^[jt]sconfig(?:\..+)?\.json$/u
const SOURCE_LINES = 20
const DECLARED = new Set(['interface', 'class', 'type', 'enum'])
const INDENT = /^\s*/u

type QuickInfo = NonNullable<Awaited<ReturnType<typeof getQuickInfo>>>
type Definition = Awaited<ReturnType<typeof getDefinition>>

const hovers = new Map<string, Promise<TypeHover | null>>()

const makeMemo = <Value>(ms: number) => {
  const kept = new Map<string, { at: number; value: Value }>()

  return (key: string, make: () => Value) => {
    const found = kept.get(key)

    if (found !== undefined && Date.now() - found.at < ms) {
      return found.value
    }

    const value = make()

    kept.set(key, { at: Date.now(), value })

    return value
  }
}

const rememberPlace = makeMemo<{ root: string | null }>(PLACE_MS)
const rememberHead = makeMemo<Promise<string>>(HEAD_MS)

const findPlace = (request: TypeHoverRequest) =>
  rememberPlace(`${request.place}|${request.branch}`, () => {
    const worktree = getWorktree(findReviewAddress(request))

    return { root: worktree === null ? null : realpathSync(worktree) }
  })

const getHead = (root: string) => rememberHead(root, () => readHead(root))

const isFile = (file: string) => {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}

const hasConfig = (dir: string, root: string): boolean => {
  if (readdirSync(dir).some((name) => CONFIG.test(name))) {
    return true
  }

  return dir !== root && dir.startsWith(root) && hasConfig(path.dirname(dir), root)
}

const toLocation = (root: string, found: Definition) => {
  if (found === null) {
    return null
  }

  const relative = path.relative(root, found.file)
  const isInside = !relative.startsWith('..') && !path.isAbsolute(relative)

  return { path: isInside ? relative : found.file, line: found.line }
}

const dedent = (lines: string[]) => {
  const indent = Math.min(
    ...lines.filter((line) => line.trim() !== '').map((line) => INDENT.exec(line)?.[0].length ?? 0),
  )

  return lines.map((line) => line.slice(indent))
}

const readDeclaration = (info: QuickInfo, found: Definition, shown: Shown) => {
  const context = found?.context ?? null

  if (!DECLARED.has(info.kind) || found === null || context === null) {
    return null
  }

  try {
    const { from, to } = context

    const lines = readFileSync(sourceOf(found.file, shown), 'utf8')
      .split('\n')
      .slice(from - 1, to)

    const kept = lines.length > SOURCE_LINES ? [...lines.slice(0, SOURCE_LINES), '  …'] : lines

    return lines.length === 0 ? null : dedent(kept).join('\n')
  } catch {
    return null
  }
}

const toHover = (
  root: string,
  info: QuickInfo,
  { found, shown }: { found: Definition; shown: Shown },
): TypeHover => {
  const display = readDeclaration(info, found, shown) ?? info.display

  return {
    display,
    html: highlightTypeScript(display.split('\n')).join('\n'),
    documentation: info.documentation,
    tags: info.tags.map((tag) => ({ name: tag.name, text: tag.text.trim() })),
    definition: toLocation(root, found),
  }
}

const lookUp = async (root: string, at: Asked, shown: Shown) => {
  const info = await getQuickInfo(root, at)

  if (info === null || info.display === '') {
    return null
  }

  const found = await getDefinition(root, at)

  const said =
    info.kind === 'alias' && found !== null
      ? ((await getQuickInfo(root, { ...found, from: copyOf(found.file, shown) })) ?? info)
      : info

  return toHover(root, said, { found, shown })
}

const forget = async (key: string, lookup: Promise<TypeHover | null>) => {
  try {
    await lookup
  } catch {
    hovers.delete(key)
  }
}

const keep = (key: string, lookup: Promise<TypeHover | null>) => {
  hovers.set(key, lookup)

  const [oldest] = hovers.keys()

  if (hovers.size > HOVERS_KEPT && oldest !== undefined) {
    hovers.delete(oldest)
  }

  void forget(key, lookup)

  return lookup
}

const within = async (lookup: Promise<TypeHover | null>, ms: number) => {
  const late = Promise.withResolvers<null>()

  const timer = setTimeout(() => {
    late.resolve(null)
  }, ms)

  try {
    return await Promise.race([lookup, late.promise])
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const findFile = (request: TypeHoverRequest) => {
  const { root } = findPlace(request)
  const file = root === null ? '' : path.resolve(root, request.path)

  if (root === null || !file.startsWith(`${root}${path.sep}`) || !isFile(file)) {
    return null
  }

  return hasConfig(path.dirname(file), root) ? { root, file } : null
}

const findHover = async (request: TypeHoverRequest) => {
  const found = findFile(request)

  if (found === null) {
    return null
  }

  const { root, file } = found
  const shown = await findShown(root, file, request.blob)
  const version = shown === null ? statSync(file).mtimeMs : request.blob
  const stamp = [await getHead(root), version].join('|')
  const key = [root, stamp, request.path, request.line, request.column].join('|')

  const lookup =
    hovers.get(key) ??
    keep(
      key,
      lookUp(
        root,
        { file, line: request.line, offset: request.column + 1, from: copyOf(file, shown) },
        shown,
      ),
    )

  return { lookup }
}

const getTypeHover = async (request: TypeHoverRequest) => {
  if (!isTypedPath(request.path)) {
    return null
  }

  try {
    const found = await findHover(request)

    return found === null ? null : await within(found.lookup, LOOKUP_MS)
  } catch {
    return null
  }
}

export { getTypeHover }
