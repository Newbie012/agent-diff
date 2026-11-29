import * as v from 'valibot'

import { ask } from './tsserver.server.ts'
import type { Position } from './tsserver.server.ts'

const tagSchema = v.object({
  name: v.string(),
  text: v.optional(v.union([v.string(), v.array(v.object({ text: v.string() }))]), ''),
})

const quickInfoSchema = v.object({
  kind: v.string(),
  displayString: v.string(),
  documentation: v.optional(v.union([v.string(), v.array(v.object({ text: v.string() }))]), ''),
  tags: v.optional(v.array(tagSchema), []),
})

const locationSchema = v.object({ line: v.number(), offset: v.number() })

const definitionSchema = v.array(
  v.object({
    file: v.string(),
    start: locationSchema,
    contextStart: v.optional(locationSchema),
    contextEnd: v.optional(locationSchema),
  }),
)

const toText = (parts: string | { text: string }[]) =>
  typeof parts === 'string' ? parts : parts.map((part) => part.text).join('')

const getQuickInfo = async (worktree: string, at: Position) => {
  const parsed = v.safeParse(quickInfoSchema, await ask(worktree, 'quickinfo', at))

  if (!parsed.success) {
    return null
  }

  const { kind, displayString, documentation, tags } = parsed.output

  return {
    kind,
    display: displayString,
    documentation: toText(documentation),
    tags: tags.map((tag) => ({ name: tag.name, text: toText(tag.text) })),
  }
}

const getDefinition = async (worktree: string, at: Position) => {
  const parsed = v.safeParse(definitionSchema, await ask(worktree, 'definition', at))
  const [first] = parsed.success ? parsed.output : []

  return first === undefined
    ? null
    : {
        file: first.file,
        line: first.start.line,
        offset: first.start.offset,
        context:
          first.contextStart === undefined || first.contextEnd === undefined
            ? null
            : { from: first.contextStart.line, to: first.contextEnd.line },
      }
}

export { getDefinition, getQuickInfo }
