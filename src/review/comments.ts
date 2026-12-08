import { Effect, Option } from "effect"
import { WHOLE_FILE, type Side } from "../domain/patch/index.ts"
import { Git, type Worktree } from "../service/git/index.ts"
import { codeBlocks, placesOf, sliceHolding, spansOf, type Layer, type Ticket } from "../domain/layers/index.ts"
import {
  Store,
  type Batch,
  type StoreUnreadable,
  type StoreUnwritable,
} from "../service/store/index.ts"
import { UnknownComment } from "./error.ts"
import { patches as patchesIn, realOf, worktreeAt, type BranchReading } from "./branches.ts"
import { anchorWith, layerOfRange, type Between } from "./patches.ts"
import { placedAll, versionAt, versionOf } from "./placing.ts"
import { inLayers, layerHolding, type InLayer } from "./layered.ts"

const POLL = "500 millis"

export type CommentRequest = {
  readonly file: string
  readonly start: number
  readonly end: number
  readonly body: string
  readonly side: Side
  readonly id: string
  readonly at: string
  readonly remark?: string | undefined
  readonly theirs?: boolean | undefined
  readonly draft?: string | undefined
  readonly range?: Between | undefined
}

export type ReplyRequest = {
  readonly to: string
  readonly body: string
  readonly id: string
  readonly at: string
}

export type Turn = {
  readonly voice: "reviewer" | "agent"
  readonly body: string
}

export type PendingComment = {
  readonly id: string
  readonly at: string
  readonly head: string
  readonly file: string
  readonly side: Side
  readonly start: number
  readonly end: number
  readonly snippet: string
  readonly body: string
  readonly placed?: boolean | undefined
  readonly outdated?: boolean | undefined
  readonly reworded?: boolean | undefined
  readonly version?: string | undefined
  readonly blob?: string | undefined
  readonly replyTo?: string | undefined
  readonly layer?: string | undefined
  readonly layerAddress?: string | undefined
  readonly ticket?: string | undefined
  readonly thread?: ReadonlyArray<Turn> | undefined
  readonly theirs?: boolean | undefined
  readonly draft?: string | undefined
  readonly layerAt?: string | undefined
  readonly layerKey?: string | undefined
  readonly layerOutdated?: boolean | undefined
  readonly layerFile?: string | undefined
}

export type Written = readonly [CommentRequest, ...ReadonlyArray<CommentRequest>]

const bodyOf = (entry: { readonly body: string }): string => entry.body

const saidTo = (
  spoken: ReadonlyArray<{ readonly comment: string }>,
  id: string,
): number => spoken.filter((entry) => entry.comment === id).length

type Spoken = {
  readonly comment: string
  readonly body: string
  readonly asks: boolean
  readonly at: string
}

type Conversation = {
  readonly spoken: ReadonlyArray<Spoken>
  readonly settled: Readonly<Record<string, string>>
  readonly removed: Readonly<Record<string, string>>
  readonly head: string
  readonly shown: ReadonlySet<string>
  readonly read: Readonly<Record<string, number>>
  readonly taken: Readonly<Record<string, string>>
}

type Spun = {
  readonly voice: "reviewer" | "agent"
  readonly body: string
  readonly at: string
  readonly asks: boolean
}

const spunOf = (
  replies: ReadonlyArray<PendingComment>,
  said: ReadonlyArray<Spoken>,
): ReadonlyArray<Spun> =>
  [
    ...replies.map((reply) => ({ voice: "reviewer" as const, body: reply.body, at: reply.at, asks: false })),
    ...said.map((entry) => ({ voice: "agent" as const, body: entry.body, at: entry.at, asks: entry.asks })),
  ].toSorted((one, other) => (one.at < other.at ? -1 : one.at > other.at ? 1 : 0))

const sentOf = (
  comment: PendingComment,
  replies: ReadonlyArray<PendingComment>,
  conversation: Conversation,
) => {
  const { spoken, settled, removed, head, shown, read, taken } = conversation
  const ids = new Set([comment.id, ...replies.map((reply) => reply.id)])
  const said = spoken.filter((entry) => ids.has(entry.comment))
  const seen = [...ids].reduce((total, id) => total + (read[id] ?? 0), 0)
  const spun = spunOf(replies, said)
  const last = spun.at(-1)
  const takenAt = [...ids].flatMap((id) => taken[id] ?? []).toSorted().at(-1)
  return {
    id: comment.id,
    at: comment.at,
    file: comment.file,
    side: comment.side,
    start: comment.start,
    end: comment.end,
    body: comment.body,
    snippet: comment.snippet,
    settled: Object.hasOwn(settled, comment.id),
    removed: Object.hasOwn(removed, comment.id),
    stale: comment.head !== head,
    outdated: comment.placed !== false && comment.outdated === true,
    reworded: comment.placed !== false && comment.reworded === true,
    outside: !shown.has(comment.file) || comment.placed === false,
    unread: Math.max(0, said.length - seen),
    asks: last?.voice === "agent" && last.asks,
    ...(takenAt === undefined ? {} : { takenAt }),
    ...(comment.draft === undefined ? {} : { draft: comment.draft }),
    answers: said.map(bodyOf),
    turns: spun.map((turn) => ({ voice: turn.voice, body: turn.body }) satisfies Turn),
  }
}

const placedNow = Effect.fn("Review.Comment.placedNow")(function* (
  reading: BranchReading,
  held: ReadonlyArray<PendingComment>,
) {
  const anchors = held.map((comment) => ({
    path: comment.file,
    side: comment.side,
    start: comment.start,
    end: comment.end,
    snippet: comment.snippet,
    blob: comment.blob ?? "",
    version: comment.version,
  }))
  const placed = yield* placedAll(reading.worktree, reading.patches, anchors)
  return held.map((comment, at) => {
    const sits = placed[at]
    if (sits === undefined) return { ...comment, placed: false }
    return { ...comment, start: sits.start, end: sits.end, placed: sits.placed, outdated: sits.outdated, reworded: sits.reworded }
  })
})

const linesIn = (found: Option.Option<ReadonlyArray<string>>): ReadonlyArray<string> =>
  Option.getOrElse(found, (): ReadonlyArray<string> => [])

const trimmedLines = (snippet: string): ReadonlyArray<string> =>
  snippet
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

const NAMES_SOMETHING = /[A-Za-z0-9_$]{3}/

const worthMatching = (wanted: ReadonlyArray<string>): boolean =>
  wanted.length > 1 || (wanted[0] !== undefined && NAMES_SOMETHING.test(wanted[0]))

const blockAt = (
  source: ReadonlyArray<string>,
  wanted: ReadonlyArray<string>,
  at: number,
): boolean => wanted.every((line, step) => (source[at + step] ?? "").trim() === line)

const wholeSnippetIn = (
  source: ReadonlyArray<string>,
  wanted: ReadonlyArray<string>,
  was: number,
): number | undefined => {
  const found = source.flatMap((_, at) =>
    blockAt(source, wanted, at) ? [at + wanted.length] : [],
  )
  if (found.length === 0) return undefined
  return found.reduce((best, line) => (Math.abs(line - was) < Math.abs(best - was) ? line : best))
}

const stillInFile = (
  comment: PendingComment,
  source: ReadonlyArray<string>,
): PendingComment => {
  const wanted = trimmedLines(comment.snippet)
  if (!worthMatching(wanted)) return comment
  const line = wholeSnippetIn(source, wanted, comment.end)
  if (line === undefined) return comment
  const span = Math.max(0, comment.end - comment.start)
  return { ...comment, start: line - span, end: line, placed: true }
}

const foundOutsideTheHunks = Effect.fn("Review.Comment.foundOutsideTheHunks")(function* (
  worktree: Worktree,
  held: ReadonlyArray<PendingComment>,
  shown: ReadonlySet<string>,
) {
  const wanted = held.filter(
    (comment) =>
      comment.placed === false &&
      shown.has(comment.file) &&
      comment.start !== WHOLE_FILE &&
      comment.snippet.trim().length > 0,
  )
  if (wanted.length === 0) return held
  const git = yield* Git
  const paths = [...new Set(wanted.map((comment) => comment.file))]
  const readOne = (path: string) =>
    Effect.map(git.source(worktree, path), (found) => [path, linesIn(found)] as const)
  const read = yield* Effect.forEach(paths, readOne)
  const sources = new Map(read)
  const asked = new Set(wanted.map((comment) => comment.id))
  return held.map((comment) =>
    asked.has(comment.id) ? stillInFile(comment, sources.get(comment.file) ?? []) : comment,
  )
})

const flatten = (batches: ReadonlyArray<Batch>): ReadonlyArray<PendingComment> =>
  batches.flatMap((batch) =>
    batch.comments.map((comment) => ({
      id: comment.id,
      at: batch.at,
      head: batch.head,
      file: comment.anchor.path,
      side: comment.anchor.side,
      start: comment.anchor.start,
      end: comment.anchor.end,
      snippet: comment.anchor.snippet,
      blob: comment.anchor.blob,
      version: comment.anchor.version,
      body: comment.body,
      replyTo: comment.replyTo,
      ...(comment.theirs === true ? { theirs: true } : {}),
      ...(comment.draft === undefined ? {} : { draft: comment.draft }),
      ...(comment.anchor.at === undefined ? {} : { layerAt: comment.anchor.at }),
      ...(comment.anchor.layer === undefined ? {} : { layerKey: comment.anchor.layer }),
    })),
  )

const writtenIn = (layered: ReadonlyMap<string, InLayer>, comment: PendingComment) => {
  const found = layered.get(comment.id)
  if (found === undefined) return {}
  return {
    layerAt: found.layerAt,
    ...(found.layerKey === undefined ? {} : { layerKey: found.layerKey }),
    ...(found.layerOutdated === true ? { layerOutdated: true } : {}),
    ...(found.layerFile === undefined ? {} : { layerFile: found.layerFile }),
    ...(found.writtenAddress === undefined ? {} : { writtenAddress: found.writtenAddress }),
    written: { start: found.layerLines.start, end: found.layerLines.end },
  }
}

export const listSent = Effect.fn("Review.Comment.listSent")(function* (reading: BranchReading) {
  const store = yield* Store
  const worktree = reading.worktree
  const spoken = yield* store.answers(worktree.path)
  const current = yield* store.state(worktree.path)
  const shown = new Set(reading.patches.map((patch) => patch.path))
  const inbox = yield* store.inbox(worktree.path)
  const written = flatten(inbox)
  const layered = yield* inLayers(worktree, inbox.flatMap((batch) => batch.comments))
  const placed = yield* placedNow(reading, written)
  const held = yield* foundOutsideTheHunks(worktree, placed, shown)
  const replies = held.filter((comment) => comment.replyTo !== undefined)
  const conversation = {
    spoken,
    settled: current.settled,
    removed: current.removed,
    head: worktree.head,
    shown,
    read: current.read,
    taken: current.taken ?? {},
  }
  const under = (comment: PendingComment): ReadonlyArray<PendingComment> =>
    replies.filter((reply) => reply.replyTo === comment.id)
  return held
    .filter((comment) => comment.replyTo === undefined)
    .map((comment) => Object.assign(sentOf(comment, under(comment), conversation), writtenIn(layered, comment)))
})

export const submitMany = Effect.fn("Review.Comment.submitMany")(function* (
  worktree: Worktree,
  requests: Written,
) {
  const store = yield* Store
  const anchoring = Effect.fn("Review.Comment.anchoring")(function* (request: CommentRequest) {
    const { range } = request
    const { patch, anchor: written } = yield* anchorWith(worktree, request, range)
    const anchored = range === undefined ? written : { ...written, ...layerOfRange(range) }
    const version =
      range === undefined ? yield* versionOf(worktree, patch, written.side) : yield* versionAt(worktree, range, patch, written.side)
    return {
      id: request.id,
      anchor: Option.match(version, { onNone: () => anchored, onSome: (kept) => ({ ...anchored, version: kept }) }),
      body: request.body,
      ...(request.remark === undefined ? {} : { remark: request.remark }),
      ...(request.theirs === true ? { theirs: true } : {}),
      ...(request.draft === undefined ? {} : { draft: request.draft }),
    }
  })
  const anchored = yield* Effect.forEach(requests, anchoring)
  const batch: Batch = {
    id: requests[0].id,
    at: requests[0].at,
    head: worktree.head,
    comments: anchored,
  }
  yield* store.submit(worktree.path, batch)
  return batch
})

export const submit = Effect.fn("Review.Comment.submit")(function* (
  worktree: Worktree,
  request: CommentRequest,
) {
  return yield* submitMany(worktree, [request])
})

const without = (
  held: Readonly<Record<string, string>>,
  key: string,
): Readonly<Record<string, string>> =>
  Object.fromEntries(Object.entries(held).filter(([held_]) => held_ !== key))

export const reply = Effect.fn("Review.Comment.reply")(function* (
  worktree: Worktree,
  request: ReplyRequest,
) {
  const store = yield* Store
  const batches = yield* store.inbox(worktree.path)
  const found = batches.flatMap((batch) => batch.comments).find((one) => one.id === request.to)
  if (found === undefined) return yield* new UnknownComment({ id: request.to })
  const root = found.replyTo ?? found.id
  const batch: Batch = {
    id: request.id,
    at: request.at,
    head: worktree.head,
    comments: [{ id: request.id, anchor: found.anchor, body: request.body, replyTo: root }],
  }
  yield* store.submit(worktree.path, batch)
  const current = yield* store.state(worktree.path)
  if (Object.hasOwn(current.settled, root)) {
    yield* store.changeState(worktree.path, (was) => ({
      ...was,
      settled: without(was.settled, root),
    }))
  }
  return batch
})

const threadBefore = (
  replied: PendingComment,
  held: ReadonlyArray<PendingComment>,
  spoken: ReadonlyArray<Spoken>,
): ReadonlyArray<Turn> => {
  const root = replied.replyTo
  const mine = held.filter((one) => one.id === root || one.replyTo === root)
  const ids = new Set(mine.map((one) => one.id))
  const said = spoken.filter((entry) => ids.has(entry.comment))
  return spunOf(
    mine.filter((one) => one.at < replied.at),
    said.filter((entry) => entry.at < replied.at),
  ).map((turn) => ({ voice: turn.voice, body: turn.body }) satisfies Turn)
}

type Over = { readonly at: number; readonly room: number }

const sameRange = (layers: ReadonlyArray<Layer>, holding: Layer): ReadonlyArray<number> =>
  layers.flatMap((layer, at) => (layer.range?.ref === holding.range?.ref && layer.range?.at === holding.range?.at ? [at] : []))

type Held = { readonly layers: ReadonlyArray<Layer>; readonly tickets: ReadonlyArray<Ticket> }

type AsWritten = { readonly comment: PendingComment; readonly layered: InLayer | undefined }

const linesWritten = ({ comment, layered }: AsWritten) =>
  layered === undefined
    ? { path: comment.file, side: comment.side, start: comment.start, end: comment.end }
    : { ...layered.layerLines, path: layered.layerFile ?? comment.file }

const layerWritten = (held: Held, written: AsWritten): number | undefined => {
  const { layers } = held
  const holding = layerHolding(layers, { at: written.comment.layerAt, layer: written.comment.layerKey })
  if (holding === undefined) return undefined
  const found = holding.sliced === true ? sameRange(layers, holding) : [layers.indexOf(holding)]
  const places = placesOf(layers.length, held.tickets)
  const claims = found.map((at) => ({ address: places[at]?.address ?? "", spans: spansOf(layers.slice(at, at + 1)) }))
  const at = found[sliceHolding(claims, linesWritten(written), written.layered?.writtenAddress)]
  return at === undefined || at === -1 ? undefined : at
}

const layerOver = (held: Held, comment: PendingComment, written: AsWritten): number | undefined => {
  if (comment.layerAt !== undefined) return layerWritten(held, written)
  const layers = held.layers
  const over = layers.flatMap((layer, at) =>
    (layer.range === undefined ? codeBlocks(layer) : [])
      .filter(
        (block) =>
          block.path === comment.file &&
          comment.start <= block.end &&
          comment.end >= block.start,
      )
      .map((block): Over => ({ at, room: block.end - block.start })),
  )
  return over.reduce<Over | undefined>(
    (tightest, one) => (tightest === undefined || one.room < tightest.room ? one : tightest),
    undefined,
  )?.at
}

const layersOn = Effect.fn("Review.Comment.layersOn")(function* (worktree: string) {
  const store = yield* Store
  const found = yield* store.layers(worktree)
  return Option.match(found, {
    onNone: (): Held => ({ layers: [], tickets: [] }),
    onSome: (held): Held => ({ layers: held.layers, tickets: held.tickets ?? [] }),
  })
})

const namedBy = (held: Held, at: number): { layer?: string; layerAddress?: string; ticket?: string } => {
  const layer = held.layers[at]
  const place = placesOf(held.layers.length, held.tickets)[at]
  if (layer === undefined || place === undefined) return {}
  const ticket = held.tickets.find((one) => at >= one.first && at < one.first + one.count)
  return {
    layer: layer.title,
    layerAddress: place.address,
    ...(ticket === undefined ? {} : { ticket: ticket.title }),
  }
}

const atHead = Effect.fn("Review.Comment.atHead")(function* (
  resolved: string,
  owed: ReadonlyArray<PendingComment>,
) {
  const ranged = owed.filter((one) => one.layerAt !== undefined)
  if (ranged.length === 0) return owed
  const worktree = yield* worktreeAt(resolved)
  const placed = yield* placedNow({ worktree, patches: yield* patchesIn(worktree) }, ranged)
  const byId = new Map(placed.map((one) => [one.id, one]))
  return owed.map((one) => byId.get(one.id) ?? one)
})

const layeredIn = (resolved: string, batches: ReadonlyArray<Batch>, held: Held) =>
  Effect.gen(function* () {
    const comments = batches.flatMap((batch) => batch.comments)
    if (!held.layers.some((one) => one.sliced === true)) return new Map<string, InLayer>()
    if (!comments.some((one) => one.anchor.at !== undefined)) return new Map<string, InLayer>()
    return yield* inLayers(yield* worktreeAt(resolved), comments)
  }).pipe(Effect.orElseSucceed(() => new Map<string, InLayer>()))

const dressed = Effect.fn("Review.Comment.dressed")(function* (
  resolved: string,
  batches: ReadonlyArray<Batch>,
) {
  const store = yield* Store
  const written = flatten(batches)
  const owed = yield* atHead(resolved, written).pipe(Effect.orElseSucceed(() => written))
  if (owed.length === 0) return owed
  const held = yield* layersOn(resolved)
  const asWritten = new Map(written.map((one) => [one.id, one]))
  const layered = yield* layeredIn(resolved, batches, held)
  const under = (one: PendingComment): PendingComment => {
    const at = layerOver(held, one, { comment: asWritten.get(one.id) ?? one, layered: layered.get(one.id) })
    return at === undefined ? one : Object.assign({}, one, namedBy(held, at))
  }
  if (owed.every((one) => one.replyTo === undefined)) return owed.map(under)
  const inbox = flatten(yield* store.inbox(resolved))
  const spoken = yield* store.answers(resolved)
  const carried = (one: PendingComment): PendingComment =>
    one.replyTo === undefined ? one : Object.assign({}, one, { thread: threadBefore(one, inbox, spoken) })
  return owed.map(carried).map(under)
})

export const take = Effect.fn("Review.Comment.take")(function* (worktreePath: string) {
  const store = yield* Store
  const resolved = yield* realOf(worktreePath)
  const at = new Date().toISOString()
  yield* Effect.ignore(store.noteWatching(resolved, at))
  return yield* dressed(resolved, yield* store.take(resolved, at))
})

export type Waited = {
  readonly comments: ReadonlyArray<PendingComment>
  readonly replaced: boolean
}

type Listen = {
  readonly resolved: string
  readonly deadline: number
  readonly wait: string
}

const REPLACED: Waited = { comments: [], replaced: true }

const listened = (
  listen: Listen,
): Effect.Effect<Waited, StoreUnreadable | StoreUnwritable, Store | Git> =>
  Effect.gen(function* () {
    const store = yield* Store
    const at = new Date().toISOString()
    yield* Effect.ignore(store.noteWatching(listen.resolved, at))
    const taken = yield* store.takeListening(listen.resolved, at, listen.wait)
    if (Option.isNone(taken)) return REPLACED
    const comments = yield* dressed(listen.resolved, taken.value)
    if (comments.length > 0 || Date.now() >= listen.deadline) return { comments, replaced: false }
    return yield* Effect.sleep(POLL).pipe(Effect.flatMap(() => listened(listen)))
  })

export const awaitTaken = Effect.fn("Review.Comment.awaitTaken")(function* (
  worktreePath: string,
  deadline: number,
  wait: string,
) {
  const store = yield* Store
  const resolved = yield* realOf(worktreePath)
  yield* store.listen(resolved, wait, new Date().toISOString())
  return yield* listened({ resolved, deadline, wait })
})

const WAIT_ALIVE_MS = 3000

type Standing = "mine" | "theirs" | "free"

const standingOf = Effect.fn("Review.Comment.standingOf")(function* (
  resolved: string,
  listener: string,
  now: number,
) {
  const store = yield* Store
  const holding = yield* store.listening(resolved)
  if (Option.isNone(holding)) return "free" satisfies Standing
  if (holding.value.wait === listener) return "mine" satisfies Standing
  const watching = yield* store.watching(resolved)
  const alive = Option.isSome(watching) && now - Date.parse(watching.value.lookedAt) < WAIT_ALIVE_MS
  return (alive ? "theirs" : "free") satisfies Standing
})

export const pushed = Effect.fn("Review.Comment.pushed")(function* (
  worktreePath: string,
  listener: string,
) {
  const store = yield* Store
  const resolved = yield* realOf(worktreePath)
  const now = new Date()
  const standing: Standing = yield* standingOf(resolved, listener, now.getTime())
  if (standing === "theirs") return REPLACED
  if (standing === "free") yield* store.listen(resolved, listener, now.toISOString())
  const taken = yield* store.takeListening(resolved, now.toISOString(), listener)
  if (Option.isNone(taken)) return REPLACED
  const handed: Waited = { comments: yield* dressed(resolved, taken.value), replaced: false }
  return handed
})

export const markRead = Effect.fn("Review.Comment.markRead")(function* (worktree: Worktree, id: string) {
  const store = yield* Store
  const spoken = yield* store.answers(worktree.path)
  const held = flatten(yield* store.inbox(worktree.path))
  const ids = [id, ...held.filter((one) => one.replyTo === id).map((one) => one.id)]
  const counted = ids.map((one) => ({ id: one, seen: saidTo(spoken, one) }))
  const current = yield* store.state(worktree.path)
  const owed = counted.filter((one) => (current.read[one.id] ?? 0) < one.seen)
  if (owed.length === 0) return { id, unread: 0 }
  const read = { ...current.read }
  for (const one of owed) read[one.id] = one.seen
  yield* store.changeState(worktree.path, (was) => ({ ...was, read }))
  return { id, unread: 0 }
})
