import { getDrafts, getPull, getRemarks } from './adiff-review.server.ts'
import type { AdiffDraft, AdiffRemark } from './adiff-review.server.ts'
import type { Address } from './adiff.server.ts'

const KEEP_MS = 60_000

interface Extras {
  pull: Awaited<ReturnType<typeof getPull>>
  remarks: AdiffRemark[]
  drafts: AdiffDraft[]
}

const kept = new Map<string, { at: number; extras: Promise<Extras> }>()

const keyOf = (address: Address) => `${address.repo}|${address.branch}`

const quietly = async <Value>(work: Promise<Value>, fallback: Value) => {
  try {
    return await work
  } catch {
    return fallback
  }
}

const readExtras = async (address: Address): Promise<Extras> => {
  const pull = await getPull(address)

  const [remarks, drafts] = await Promise.all([
    pull === null ? Promise.resolve([]) : quietly(getRemarks(address), []),
    quietly(getDrafts(address), []),
  ])

  return { pull, remarks, drafts }
}

const getExtras = (address: Address, { isFresh }: { isFresh: boolean }) => {
  const found = kept.get(keyOf(address))

  if (!isFresh && found !== undefined && Date.now() - found.at < KEEP_MS) {
    return found.extras
  }

  const extras = readExtras(address)

  kept.set(keyOf(address), { at: Date.now(), extras })

  return extras
}

const forgetExtras = (address: Address) => {
  kept.delete(keyOf(address))
}

export { forgetExtras, getExtras }
export type { Extras }
