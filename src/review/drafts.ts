import { Effect, Option } from "effect"
import { Forge, type ForgeComment } from "../service/forge/index.ts"
import { Store, type StoredDraft } from "../service/store/index.ts"
import { NoLineAtHead, NothingDrafted, PartlySent, PullMoved, UnknownDraft } from "./error.ts"
import { startingWith } from "./ids.ts"
import type { Side } from "../domain/patch/index.ts"
import type { Worktree } from "../service/git/index.ts"
import { patches as patchesIn } from "./branches.ts"
import { anchorWith, layerOfRange, type Between } from "./patches.ts"
import { placedAll, versionAt, type Placed } from "./placing.ts"
import { addressesOf } from "./layers.ts"

export type DraftRequest = {
  readonly file: string
  readonly start: number
  readonly end: number
  readonly body: string
  readonly side: Side
  readonly id: string
  readonly at: string
  readonly wroteBy: "reviewer" | "agent"
  readonly range?: Between | undefined
}

export type LayerLines = {
  readonly side: Side
  readonly start: number
  readonly end: number
}

export type ReportedDraft = {
  readonly id: string
  readonly file: string
  readonly side: Side
  readonly start: number
  readonly end: number
  readonly body: string
  readonly snippet: string
  readonly at: string
  readonly wroteBy: "reviewer" | "agent"
  readonly unread: boolean
  readonly layerAt?: string
  readonly layerKey?: string
  readonly layerLines?: LayerLines
  readonly writtenAddress?: string
  readonly layerAddress?: string
}

type Seen = Readonly<Record<string, string>>

const unreadIn = (draft: StoredDraft, seen: Seen): boolean => {
  if (draft.wroteBy !== "agent") return false
  const last = seen[draft.id]
  return last === undefined || last < draft.at
}

export type Dispatched = {
  readonly sent: number
  readonly url: string
  readonly held: number
}

const writtenInLayer = (draft: StoredDraft): Pick<ReportedDraft, "layerAt" | "layerKey" | "layerLines" | "writtenAddress"> =>
  draft.anchor.at === undefined
    ? {}
    : {
        layerAt: draft.anchor.at,
        ...(draft.anchor.layer === undefined ? {} : { layerKey: draft.anchor.layer }),
        ...(draft.anchor.address === undefined ? {} : { writtenAddress: draft.anchor.address }),
        layerLines: { side: draft.anchor.side, start: draft.anchor.start, end: draft.anchor.end },
      }

const reported = (draft: StoredDraft, seen: Seen, sits?: Placed): ReportedDraft => ({
  id: draft.id,
  file: draft.anchor.path,
  side: draft.anchor.side,
  start: sits?.start ?? draft.anchor.start,
  end: sits?.end ?? draft.anchor.end,
  body: draft.body,
  snippet: draft.anchor.snippet,
  at: draft.at,
  wroteBy: draft.wroteBy,
  unread: unreadIn(draft, seen),
  ...writtenInLayer(draft),
})

const atHead = Effect.fn("Review.Draft.atHead")(function* (worktree: Worktree, held: ReadonlyArray<StoredDraft>) {
  if (!held.some((one) => one.anchor.at !== undefined)) return held.map((): Placed | undefined => undefined)
  const placed = yield* placedAll(worktree, yield* patchesIn(worktree), held.map((one) => one.anchor))
  return held.map((one, at) => (one.anchor.at === undefined ? undefined : placed[at]))
})

export const list = Effect.fn("Review.Draft.list")(function* (worktree: Worktree) {
  const store = yield* Store
  const seen = (yield* store.state(worktree.path)).seen
  const held = yield* store.drafts(worktree.path)
  const places = yield* atHead(worktree, held)
  const drafts = held.map((one, at) => reported(one, seen, places[at]))
  const addresses = yield* addressesOf(worktree, drafts.map((one) => ({ ...one, about: "line" as const })))
  return drafts.map((one, at): ReportedDraft => {
    const address = addresses[at]
    return address === undefined ? one : { ...one, layerAddress: address }
  })
})

const anchoredIn = Effect.fn("Review.Draft.anchoredIn")(function* (worktree: Worktree, request: DraftRequest) {
  const { range } = request
  const { patch, anchor: written } = yield* anchorWith(worktree, request, range)
  if (range === undefined) return written
  const version = yield* versionAt(worktree, range, patch, written.side)
  const inLayer = { ...written, ...layerOfRange(range) }
  return Option.match(version, { onNone: () => inLayer, onSome: (kept) => ({ ...inLayer, version: kept }) })
})

export const markSeen = Effect.fn("Review.Draft.markSeen")(function* (
  worktree: Worktree,
  id: string,
  at: string,
) {
  const store = yield* Store
  yield* store.changeState(worktree.path, (current) => ({
    ...current,
    seen: { ...current.seen, [id]: at },
  }))
})

export const add = Effect.fn("Review.Draft.add")(function* (worktree: Worktree, request: DraftRequest) {
  const store = yield* Store
  const anchored = yield* anchoredIn(worktree, request)
  const held = yield* store.drafts(worktree.path)
  const one: StoredDraft = {
    id: request.id,
    anchor: anchored,
    body: request.body,
    at: request.at,
    wroteBy: request.wroteBy,
  }
  yield* store.saveDrafts(worktree.path, [...held, one])
  return reported(one, {})
})

export type Rewrite = {
  readonly id: string
  readonly body: string
  readonly at: string
  readonly by: "reviewer" | "agent"
}

export const idStarting = Effect.fn("Review.Draft.idStarting")(function* (worktree: Worktree, given: string) {
  const store = yield* Store
  const held = yield* store.drafts(worktree.path)
  return yield* startingWith(held.map((one) => one.id), given)
})

export const edit = Effect.fn("Review.Draft.edit")(function* (worktree: Worktree, rewrite: Rewrite) {
  const store = yield* Store
  const held = yield* store.drafts(worktree.path)
  const found = held.find((one) => one.id === rewrite.id)
  if (found === undefined) return yield* new UnknownDraft({ id: rewrite.id })
  const said: StoredDraft = { ...found, body: rewrite.body, at: rewrite.at, wroteBy: rewrite.by }
  const next = held.map((one) => (one.id === rewrite.id ? said : one))
  yield* store.saveDrafts(worktree.path, next)
  return reported(said, (yield* store.state(worktree.path)).seen)
})

export const drop = Effect.fn("Review.Draft.drop")(function* (worktree: Worktree, id: string) {
  const store = yield* Store
  const held = yield* store.drafts(worktree.path)
  if (!held.some((one) => one.id === id)) return yield* new UnknownDraft({ id })
  yield* store.saveDrafts(
    worktree.path,
    held.filter((one) => one.id !== id),
  )
  return { dropped: id }
})

const sameCommit = (one: string, two: string): boolean => {
  const short = one.length <= two.length ? one : two
  const long = one.length <= two.length ? two : one
  return short.length > 0 && long.startsWith(short)
}

const commentOf = (draft: StoredDraft, sits: Placed | undefined): ForgeComment => ({
  path: draft.anchor.path,
  start: sits?.start ?? draft.anchor.start,
  line: sits?.end ?? draft.anchor.end,
  side: draft.anchor.side,
  body: draft.body,
})

type Sitting = { readonly draft: StoredDraft; readonly sits: Placed | undefined }

const hasALine = (sits: Placed | undefined): boolean =>
  sits === undefined || (sits.placed && !(sits.outdated && !sits.reworded))

const keptAfter = Effect.fn("Review.Draft.keptAfter")(function* (
  worktree: Worktree,
  held: ReadonlyArray<StoredDraft>,
  landed: ReadonlyArray<string>,
) {
  const store = yield* Store
  const gone = new Set(landed)
  const kept = held.filter((one) => !gone.has(one.id))
  const asked = new Set(held.map((one) => one.id))
  const since = (yield* store.drafts(worktree.path)).filter((one) => !asked.has(one.id))
  const waiting = [...kept, ...since]
  yield* store.saveDrafts(worktree.path, waiting)
  return { kept, since, waiting }
})

const posting = Effect.fn("Review.Draft.posting")(function* (repo: string, worktree: Worktree, postable: ReadonlyArray<Sitting>) {
  if (postable.length === 0) return { url: "", landed: [] as ReadonlyArray<string> }
  const forge = yield* Forge
  const sent = yield* forge.review(repo, worktree.branch, postable.map((one) => commentOf(one.draft, one.sits)))
  return { url: sent.url, landed: sent.landed.flatMap((at) => postable[at]?.draft.id ?? []) }
})

const sending = Effect.fn("Review.Draft.sending")(function* (repo: string, worktree: Worktree) {
  const store = yield* Store
  const forge = yield* Forge
  const branch = worktree.branch
  const held = yield* store.drafts(worktree.path)
  if (held.length === 0) return yield* new NothingDrafted({ branch })
  const head = yield* forge.head(repo, branch)
  if (!sameCommit(worktree.head, head)) {
    return yield* new PullMoved({ branch, was: worktree.head, now: head })
  }
  const places = yield* atHead(worktree, held)
  const sitting = held.map((draft, at): Sitting => ({ draft, sits: places[at] }))
  const lineless = sitting.filter((one) => !hasALine(one.sits)).map((one) => one.draft.id)
  const sent = yield* posting(repo, worktree, sitting.filter((one) => hasALine(one.sits)))
  const { kept, since, waiting } = yield* keptAfter(worktree, held, sent.landed)
  const told = { branch, url: sent.url, sent: sent.landed.length, held: waiting.length }
  if (kept.length > lineless.length) {
    return yield* new PartlySent({ ...told, landed: sent.landed, kept: kept.map((one) => one.id) })
  }
  if (lineless.length > 0) return yield* new NoLineAtHead({ ...told, kept: lineless })
  return { sent: held.length, url: sent.url, held: since.length } satisfies Dispatched
})

export const dispatch = Effect.fn("Review.Draft.dispatch")(function* (repo: string, worktree: Worktree) {
  const store = yield* Store
  return yield* store.whileHoldingDrafts(worktree.path, sending(repo, worktree))
})
