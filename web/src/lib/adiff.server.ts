import * as v from 'valibot'

import { layersSchema, markedSchema, threadsSchema, toLayers } from './adiff-answers.ts'
import { ask } from './adiff-process.server.ts'

const rowSchema = v.object({
  kind: v.picklist(['context', 'added', 'removed', 'note']),
  old: v.optional(v.number()),
  new: v.optional(v.number()),
  text: v.string(),
  /** The layers whose spans hold the row, from 1. */
  layers: v.optional(v.array(v.number()), []),
  /** The layers that, open, keep this changed row in place as a quiet line rather than fold it. */
  quietIn: v.optional(v.array(v.number()), []),
})

const hunkSchema = v.object({
  header: v.optional(v.string(), ''),
  rows: v.array(rowSchema),
})

const patchFileSchema = v.object({
  path: v.string(),
  previousPath: v.optional(v.string(), ''),
  status: v.picklist(['added', 'deleted', 'renamed', 'copied', 'changed']),
  binary: v.optional(v.boolean(), false),
  generated: v.optional(v.boolean(), false),
  added: v.number(),
  removed: v.number(),
  hunks: v.array(hunkSchema),
  enclosedBy: v.optional(v.array(v.number()), []),
  scopes: v.optional(v.array(v.object({ line: v.number(), text: v.string() })), []),
  /** The file's content as git names it, so a mark can name the version it was made on. */
  blob: v.optional(v.string(), ''),
})

const patchSchema = v.object({
  patch: v.object({
    branch: v.string(),
    base: v.string(),
    head: v.string(),
    mergeBase: v.optional(v.string(), ''),
    files: v.array(patchFileSchema),
    /** Every path in the order the terminal's file tree lists them. */
    order: v.array(v.string()),
  }),
})

const sentSchema = v.object({
  batch: v.object({ comments: v.array(v.object({ id: v.string() })) }),
})

const failureSchema = v.object({
  error: v.object({ type: v.string(), suggestion: v.optional(v.string(), '') }),
})

interface Address {
  repo: string
  branch: string
  base: string | undefined
}

class AdiffFailureError extends Error {
  readonly type: string

  constructor(type: string, message: string) {
    super(message)
    this.name = 'AdiffFailureError'
    this.type = type
  }
}

/**
 * Why adiff refused a write, said to the reviewer. adiff's own `suggestion` is advice to an agent
 * (which command to run next), so a failure the reviewer can meet on the page reads from here.
 */
const SAID_TO_REVIEWER: Partial<Record<string, string>> = {
  UnknownFile:
    'adiff does not find this file in the branch’s diff. It may have left the diff since the page read it; reload to see the diff as it is now',
  UnselectableRange:
    'adiff does not find those lines in this file’s diff any more. Reload, then pick them again',
  UnknownBase:
    'adiff cannot find the base this review is read against, or it shares no history with the branch. Pick another base',
  UnknownComment: 'adiff no longer has that comment. Reload to see the thread as it is now',
  UnknownDraft: 'adiff no longer holds that note. Reload to see the notes as they are now',
  UnknownBranch: 'adiff does not find the branch checked out in any worktree',
}

const toFailure = (answer: unknown) => {
  const parsed = v.safeParse(failureSchema, answer)

  if (!parsed.success) {
    return new AdiffFailureError('AdiffFailed', JSON.stringify(answer))
  }

  const { type, suggestion } = parsed.output.error

  return new AdiffFailureError(type, SAID_TO_REVIEWER[type] ?? (suggestion || type))
}

const runAdiff = async (args: string[]): Promise<unknown> => {
  const answered = await ask(args)

  if (answered.exit !== 0) {
    throw toFailure(answered.answer)
  }

  return answered.answer
}

const runAdiffRaw = async (args: string[]) => JSON.stringify(await runAdiff(args))

const addressed = ({ repo, branch }: Address) => ['--repo', repo, '--branch', branch]

const based = (address: Address) =>
  address.base === undefined ? addressed(address) : [...addressed(address), '--base', address.base]

/** The branch's patch, or with `layer` (an address such as `2.2`) that layer's own diff. */
const getPatch = async (
  address: Address,
  { context, file, layer }: { context: 'all' | '0'; file?: string; layer?: string },
) => {
  const only = file === undefined ? [] : ['--file', file]
  const ranged = layer === undefined ? [] : ['--layer', layer]

  const answer = await runAdiff([
    'patch',
    'show',
    ...based(address),
    '--context',
    context,
    ...only,
    ...ranged,
  ])

  return v.parse(patchSchema, answer).patch
}

/** One file's diff from the version marked reviewed to the worktree now (`patch since`). */
const NO_LAYERS = { stale: false, moved: [], summary: '', layers: [], tickets: [] }

const getLayers = async (address: Address) => {
  try {
    return v.parse(layersSchema, await runAdiff(['layers', 'show', ...addressed(address)])).layers
  } catch (error) {
    if (error instanceof AdiffFailureError && error.type === 'NoLayers') {
      return NO_LAYERS
    }

    throw error
  }
}

const progressRaw = (address: Address) => runAdiffRaw(['review', 'progress', ...based(address)])

const layersRaw = async (address: Address) => {
  try {
    return await runAdiffRaw(['layers', 'show', ...addressed(address)])
  } catch {
    return ''
  }
}

/**
 * Marks a file reviewed, and answers with the layers as they stand after it, if any. `layer` is the
 * layer's address (`2.2`), which `file review --layer` takes, not its place in the list.
 */
const markReviewed = async (
  address: Address,
  { path, layer, blob }: { path: string; layer: string | null; blob: string },
) => {
  const answer = await runAdiff([
    'file',
    'review',
    ...based(address),
    '--file',
    path,
    ...(layer === null ? [] : ['--layer', layer]),
    ...(blob === '' ? [] : ['--blob', blob]),
  ])

  const told = v.parse(markedSchema, answer).layers

  return told === undefined ? null : toLayers(told)
}

const listRaw = (address: Address) => runAdiffRaw(['comment', 'list', ...based(address)])

const getThreads = async (address: Address) =>
  v.parse(threadsSchema, JSON.parse(await listRaw(address)))

/** A picked row as adiff names it: `new:12`, or `old:40` for a row with no new line. */
interface NewThread {
  path: string
  from: string
  to: string
  body: string
  /** A stacked layer's address, whose own diff the lines are counted in. */
  layer?: string | undefined
}

const sendComment = async (address: Address, thread: NewThread, theirs: boolean) => {
  const answer = await runAdiff([
    'comment',
    'send',
    ...(theirs ? ['--theirs'] : []),
    ...based(address),
    '--file',
    thread.path,
    '--from',
    thread.from,
    '--to',
    thread.to,
    '--body',
    thread.body,
    ...(thread.layer === undefined ? [] : ['--layer', thread.layer]),
  ])

  const sent = v.safeParse(sentSchema, answer)

  return sent.success ? (sent.output.batch.comments[0]?.id ?? null) : null
}

const replyComment = async (address: Address, { id, body }: { id: string; body: string }) => {
  await runAdiff(['comment', 'reply', ...addressed(address), '--to', id, '--body', body])
}

const settleComment = async (
  address: Address,
  { id, settled }: { id: string; settled: boolean },
) => {
  await runAdiff(['comment', settled ? 'resolve' : 'reopen', ...addressed(address), '--id', id])
}

type PatchFile = v.InferOutput<typeof patchFileSchema>
type PatchRow = v.InferOutput<typeof rowSchema>

export {
  patchFileSchema,
  addressed,
  AdiffFailureError,
  based,
  runAdiff,
  getLayers,
  getPatch,
  getThreads,
  layersRaw,
  listRaw,
  markReviewed,
  progressRaw,
  replyComment,
  sendComment,
  settleComment,
}

export type { Address, NewThread, PatchFile, PatchRow }
