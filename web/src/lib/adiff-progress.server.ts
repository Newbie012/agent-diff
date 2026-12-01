import * as v from 'valibot'

import { AdiffFailureError, based, patchFileSchema, progressRaw, runAdiff } from './adiff.server.ts'
import type { Address } from './adiff.server.ts'

const sinceSchema = v.object({
  path: v.string(),
  at: v.optional(v.string(), ''),
  reviewed: v.optional(v.string(), ''),
  added: v.optional(v.number(), 0),
  removed: v.optional(v.number(), 0),
  places: v.optional(v.number(), 0),
  /** The reviewed version is in git's object store, so the change since can be shown. */
  kept: v.optional(v.boolean(), false),
  deleted: v.optional(v.boolean(), false),
  /** The layers whose lines changed since review, from 1. */
  layers: v.array(v.number()),
})

const progressSchema = v.object({
  reviewed: v.array(v.string()),
  since: v.array(sinceSchema),
  /** How many files there are to review. */
  total: v.number(),
  /** In a stack, one entry per file per layer, and how many of them are read. */
  stack: v.optional(v.object({ read: v.number(), total: v.number() })),
})

/** What adiff answers when there is no reviewed version to diff from: not marked, or not kept. */
const NO_SINCE = new Set(['NotVouched', 'VouchedVersionGone'])

/** One file's diff from the version marked reviewed, or null when adiff has no such version. */
const getSince = async (address: Address, file: string, layer?: string) => {
  try {
    const answer = await runAdiff([
      'patch',
      'since',
      ...based(address),
      '--file',
      file,
      '--context',
      'all',
      ...(layer === undefined ? [] : ['--layer', layer]),
    ])

    return v.parse(v.object({ file: patchFileSchema }), answer).file
  } catch (error) {
    if (error instanceof AdiffFailureError && NO_SINCE.has(error.type)) {
      return null
    }

    throw error
  }
}

/** Which files are reviewed, which changed since, and how many there are to review. */
const getProgress = async (address: Address) => {
  const { stack, ...progress } = v.parse(progressSchema, JSON.parse(await progressRaw(address)))

  return { ...progress, stackProgress: stack ?? null }
}

export { getProgress, getSince }
