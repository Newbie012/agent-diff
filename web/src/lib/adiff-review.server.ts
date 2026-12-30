import * as v from 'valibot'

import { addressed, based, runAdiff } from './adiff.server.ts'
import type { Address, NewThread } from './adiff.server.ts'

const removeComment = async (
  address: Address,
  { id, removed }: { id: string; removed: boolean },
) => {
  await runAdiff(['comment', removed ? 'remove' : 'restore', ...addressed(address), '--id', id])
}

const readComment = async (address: Address, { id }: { id: string }) => {
  await runAdiff(['comment', 'read', ...addressed(address), '--id', id])
}

const settleRead = async (address: Address) =>
  v.parse(
    v.object({ settled: v.number() }),
    await runAdiff(['comment', 'resolve', ...addressed(address), '--read']),
  ).settled

const askLayers = async (address: Address) => {
  await runAdiff(['layers', 'ask', ...based(address)])
}

const pullSchema = v.object({
  pull: v.object({
    number: v.number(),
    url: v.string(),
    state: v.string(),
    author: v.optional(v.string(), ''),
    theirs: v.optional(v.boolean(), false),
  }),
})

const getPull = async (address: Address) => {
  try {
    return v.parse(pullSchema, await runAdiff(['pull', 'show', ...addressed(address)])).pull
  } catch {
    return null
  }
}

const basesSchema = v.object({ bases: v.array(v.object({ ref: v.string(), said: v.string() })) })

const getBases = async (address: Address) =>
  v.parse(basesSchema, await runAdiff(['base', 'list', ...addressed(address)])).bases

const setBase = async (address: Address, { ref }: { ref: string | null }) => {
  await runAdiff(
    ref === null
      ? ['base', 'clear', ...addressed(address)]
      : ['base', 'set', ...addressed(address), '--base', ref],
  )
}

const matchesSchema = v.object({
  matches: v.array(
    v.object({ path: v.string(), line: v.number(), text: v.string(), changed: v.boolean() }),
  ),
})

const searchBranch = async (address: Address, { term }: { term: string }) =>
  v.parse(
    matchesSchema,
    await runAdiff(['branch', 'search', ...based(address), '--term', term, '--changed']),
  ).matches

const remarkSchema = v.object({
  id: v.string(),
  file: v.string(),
  side: v.picklist(['old', 'new']),
  start: v.number(),
  end: v.number(),
  by: v.string(),
  body: v.string(),
  replies: v.array(v.object({ by: v.string(), body: v.string() })),
  outdated: v.boolean(),
  placed: v.boolean(),
  state: v.string(),
})

const getRemarks = async (address: Address) =>
  v.parse(
    v.object({ remarks: v.array(remarkSchema) }),
    await runAdiff(['remark', 'list', ...addressed(address)]),
  ).remarks

const actOnRemark = async (
  address: Address,
  {
    id,
    act,
    body,
  }: { id: string; act: 'accept' | 'reply' | 'dismiss' | 'restore'; body?: string | undefined },
) => {
  const said = body === undefined || body === '' ? [] : ['--body', body]

  await runAdiff(['remark', act, ...addressed(address), '--id', id, ...said])
}

const draftSchema = v.object({
  id: v.string(),
  file: v.string(),
  side: v.picklist(['old', 'new']),
  start: v.number(),
  end: v.number(),
  body: v.string(),
  snippet: v.optional(v.string(), ''),
  at: v.string(),
  wroteBy: v.picklist(['reviewer', 'agent']),
  /** The commit a stacked layer ended at when the note was held in it. */
  layerAt: v.optional(v.string()),
  layerKey: v.optional(v.string()),
  /** Which sublayer of a ranged ticket the note was held in, when the sublayers share its key. */
  layerAddress: v.optional(v.string()),
  /** The side and lines the note was held on in that layer's own diff. */
  layerLines: v.optional(
    v.object({ side: v.picklist(['old', 'new']), start: v.number(), end: v.number() }),
  ),
})

const getDrafts = async (address: Address) =>
  v.parse(
    v.object({ drafts: v.array(draftSchema) }),
    await runAdiff(['draft', 'list', ...addressed(address)]),
  ).drafts

const addDraft = async (address: Address, draft: NewThread) => {
  await runAdiff([
    'draft',
    'add',
    '--reviewer',
    ...based(address),
    '--file',
    draft.path,
    '--from',
    draft.from,
    '--to',
    draft.to,
    '--body',
    draft.body,
    ...(draft.layer === undefined ? [] : ['--layer', draft.layer]),
  ])
}

const editDraft = async (address: Address, { id, body }: { id: string; body: string | null }) => {
  await runAdiff(
    body === null
      ? ['draft', 'drop', ...addressed(address), '--id', id]
      : ['draft', 'edit', ...addressed(address), '--id', id, '--body', body],
  )
}

const sendDrafts = async (address: Address) => {
  await runAdiff(['draft', 'send', ...addressed(address)])
}

export {
  actOnRemark,
  addDraft,
  askLayers,
  editDraft,
  getBases,
  getDrafts,
  getPull,
  getRemarks,
  readComment,
  removeComment,
  searchBranch,
  sendDrafts,
  setBase,
  settleRead,
}

export type AdiffRemark = v.InferOutput<typeof remarkSchema>
export type AdiffDraft = v.InferOutput<typeof draftSchema>
