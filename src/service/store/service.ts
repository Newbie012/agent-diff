import { mkdir, readFile, appendFile, rename, rm, stat, writeFile } from "node:fs/promises"
import { Cache, Context, Effect, Layer, Option, Schedule, Schema } from "effect"
import { Git } from "../git/index.ts"
import { StoreUnreadable, StoreUnwritable } from "./error.ts"
import {
  emptyBranchState,
  type Batch,
  type BranchState,
  type StoredAnswer,
  type StoredComment,
  type Settings,
  type StoredDraft,
  type Watching,
  type Listening,
  type StoredLayers,
  type StoredRemarks,
  type UpgradeCheck,
} from "./model.ts"
import * as Wire from "./schema.ts"
import {
  branchDir,
  inboxPath,
  outboxPath,
  reportPath,
  reportsDir,
  settingsPath,
  themePath,
  statePath,
  draftsPath,
  watchPath,
  waitPath,
  layersPath,
  remarksPath,
  upgradePath,
} from "./paths.ts"

type Shape = {
  readonly root: string
  readonly branchAt: (worktreePath: string) => Effect.Effect<string>
  readonly submit: (worktreePath: string, batch: Batch) => Effect.Effect<void, StoreUnwritable>
  readonly inbox: (worktreePath: string) => Effect.Effect<ReadonlyArray<Batch>, StoreUnreadable>
  readonly state: (worktreePath: string) => Effect.Effect<BranchState, StoreUnreadable>
  readonly saveState: (
    worktreePath: string,
    state: BranchState,
  ) => Effect.Effect<void, StoreUnwritable>
  readonly changeState: (
    worktreePath: string,
    change: (was: BranchState) => BranchState,
  ) => Effect.Effect<void, StoreUnreadable | StoreUnwritable>
  readonly saveReport: (stamp: string, text: string) => Effect.Effect<string, StoreUnwritable>
  readonly theme: Effect.Effect<Option.Option<string>, StoreUnreadable>
  readonly saveTheme: (text: string) => Effect.Effect<void, StoreUnwritable>
  readonly whileHoldingTheme: <A, E, R>(work: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StoreUnwritable, R>
  readonly settings: Effect.Effect<Settings, StoreUnreadable>
  readonly saveSettings: (next: Settings) => Effect.Effect<void, StoreUnwritable>
  readonly upgradeCheck: Effect.Effect<UpgradeCheck, StoreUnreadable>
  readonly saveUpgradeCheck: (next: UpgradeCheck) => Effect.Effect<void, StoreUnwritable>
  readonly layers: (
    worktreePath: string,
  ) => Effect.Effect<Option.Option<StoredLayers>, StoreUnreadable>
  readonly saveLayers: (
    worktreePath: string,
    layers: StoredLayers,
  ) => Effect.Effect<void, StoreUnwritable>
  readonly remarks: (
    worktreePath: string,
  ) => Effect.Effect<Option.Option<StoredRemarks>, StoreUnreadable>
  readonly saveRemarks: (
    worktreePath: string,
    remarks: StoredRemarks,
  ) => Effect.Effect<void, StoreUnwritable>
  readonly whileHoldingRemarks: <A, E, R>(
    worktreePath: string,
    work: Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | StoreUnwritable, R>
  readonly drafts: (
    worktreePath: string,
  ) => Effect.Effect<ReadonlyArray<StoredDraft>, StoreUnreadable>
  readonly saveDrafts: (
    worktreePath: string,
    drafts: ReadonlyArray<StoredDraft>,
  ) => Effect.Effect<void, StoreUnwritable>
  readonly whileHoldingDrafts: <A, E, R>(
    worktreePath: string,
    work: Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | StoreUnwritable, R>
  readonly take: (
    worktreePath: string,
    at: string,
  ) => Effect.Effect<ReadonlyArray<Batch>, StoreUnreadable | StoreUnwritable>
  readonly takeListening: (
    worktreePath: string,
    at: string,
    wait: string,
  ) => Effect.Effect<Option.Option<ReadonlyArray<Batch>>, StoreUnreadable | StoreUnwritable>
  readonly listen: (
    worktreePath: string,
    wait: string,
    since: string,
  ) => Effect.Effect<void, StoreUnwritable>
  readonly waitingIds: (worktreePath: string) => Effect.Effect<ReadonlyArray<string>, StoreUnreadable>
  readonly whileHoldingListener: Holder
  readonly saveListener: (worktreePath: string, claim: Listening) => Effect.Effect<void, StoreUnwritable>
  readonly owed: (
    worktreePath: string,
  ) => Effect.Effect<ReadonlyArray<Batch>, StoreUnreadable>
  readonly listening: (
    worktreePath: string,
  ) => Effect.Effect<Option.Option<Listening>, StoreUnreadable>
  readonly watching: (
    worktreePath: string,
  ) => Effect.Effect<Option.Option<Watching>, StoreUnreadable>
  readonly noteWatching: (
    worktreePath: string,
    at: string,
  ) => Effect.Effect<void, StoreUnwritable>
  readonly answer: (
    worktreePath: string,
    answer: StoredAnswer,
  ) => Effect.Effect<void, StoreUnwritable>
  readonly answers: (
    worktreePath: string,
  ) => Effect.Effect<ReadonlyArray<StoredAnswer>, StoreUnreadable>
}

export class Store extends Context.Service<Store, Shape>()("adiff/Store") {}

const ensureDir = Effect.fn("Store.ensureDir")(function* (path: string) {
  return yield* Effect.tryPromise({
    try: () => mkdir(path, { recursive: true }),
    catch: (cause) => new StoreUnwritable({ path, reason: String(cause) }),
  })
})

const readOptional = Effect.fn("Store.readOptional")(function* (path: string) {
  return yield* Effect.tryPromise({
    try: () => readFile(path, "utf8"),
    catch: (cause) => new StoreUnreadable({ path, reason: String(cause) }),
  }).pipe(Effect.map(Option.some), Effect.catchTag("StoreUnreadable", () => missing))
})

const missing = Effect.succeed(Option.none<string>())

const damaged = (path: string) => (reason: unknown) =>
  new StoreUnreadable({ path, reason: String(reason) })

const jsonOf = (path: string, raw: string): Effect.Effect<unknown, StoreUnreadable> =>
  Effect.try({ try: (): unknown => JSON.parse(raw), catch: damaged(path) })

const decoded = <A, I>(schema: Schema.Codec<A, I>) => {
  const decode = Schema.decodeUnknownEffect(schema)
  return (path: string, value: unknown): Effect.Effect<A, StoreUnreadable> =>
    Effect.mapError(decode(value), damaged(path))
}

const unwritable = (path: string) => (reason: unknown) =>
  new StoreUnwritable({ path, reason: String(reason) })

const besideOf = (path: string): string =>
  `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`

const wrote = (path: string, body: string): Effect.Effect<void, StoreUnwritable> => {
  const beside = besideOf(path)
  return Effect.tryPromise({ try: () => writeFile(beside, body, "utf8"), catch: unwritable(path) }).pipe(
    Effect.andThen(Effect.tryPromise({ try: () => rename(beside, path), catch: unwritable(path) })),
    Effect.tapError(() => Effect.promise(() => rm(beside, { force: true }))),
  )
}

const added = (path: string, body: string): Effect.Effect<void, StoreUnwritable> =>
  Effect.tryPromise({ try: () => appendFile(path, `${body}\n`, "utf8"), catch: unwritable(path) })

const INDENT = 2
const DRAFTS_VERSION = 1

const encoded = <A, I>(schema: Schema.Codec<A, I>) => {
  const encode = Schema.encodeEffect(schema)
  return (path: string, value: A): Effect.Effect<I, StoreUnwritable> =>
    Effect.mapError(encode(value), unwritable(path))
}

const holdsAlready = (path: string, body: string): Effect.Effect<boolean> =>
  Effect.promise(() => readFile(path, "utf8").then((was) => was === body, () => false))

const wroteIfDifferent = (path: string, body: string): Effect.Effect<void, StoreUnwritable> =>
  Effect.flatMap(holdsAlready(path, body), (same) => (same ? Effect.void : wrote(path, body)))

const writes = <A, I>(schema: Schema.Codec<A, I>, space?: number) => {
  const encode = encoded(schema)
  return (path: string, value: A): Effect.Effect<void, StoreUnwritable> =>
    Effect.flatMap(encode(path, value), (wire) => wroteIfDifferent(path, JSON.stringify(wire, undefined, space)))
}

const appends = <A, I>(schema: Schema.Codec<A, I>) => {
  const encode = encoded(schema)
  return (path: string, value: A): Effect.Effect<void, StoreUnwritable> =>
    Effect.flatMap(encode(path, value), (wire) => added(path, JSON.stringify(wire)))
}

const writeSettings = writes(Wire.Settings)
const writeUpgradeCheck = writes(Wire.UpgradeCheck, INDENT)
const writeState = writes(Wire.BranchState, INDENT)
const writeLayers = writes(Wire.StoredLayers, INDENT)
const writeRemarks = writes(Wire.StoredRemarks, INDENT)
const writeDrafts = writes(Wire.Drafts, INDENT)
const writeBatch = appends(Wire.Batch)
const writeAnswer = appends(Wire.StoredAnswer)

const asSettings = decoded(Wire.Settings)
const asUpgradeCheck = decoded(Wire.UpgradeCheck)
const asBatch = decoded(Wire.Batch)
const asAnswer = decoded(Wire.StoredAnswer)
const asState = decoded(Wire.BranchState)
const asLayers = decoded(Wire.StoredLayers)
const asRemarks = decoded(Wire.StoredRemarks)
const asDrafts = decoded(Wire.Drafts)
const asWatching = decoded(Wire.Watching)
const asListening = decoded(Wire.Listening)

const linesOf = (raw: string): ReadonlyArray<string> =>
  raw.split("\n").filter((line) => line.trim().length > 0)

const readLines = <A>(
  path: string,
  raw: string,
  as: (path: string, value: unknown) => Effect.Effect<A, StoreUnreadable>,
): Effect.Effect<ReadonlyArray<A>, StoreUnreadable> =>
  Effect.forEach(linesOf(raw), (line) =>
    jsonOf(path, line).pipe(Effect.flatMap((value) => as(path, value))),
  )

const parseSettings = Effect.fn("Store.parseSettings")(function* (path: string, raw: string) {
  const value = yield* jsonOf(path, raw)
  return yield* asSettings(path, value)
})

const parseUpgradeCheck = Effect.fn("Store.parseUpgradeCheck")(function* (path: string, raw: string) {
  const value = yield* jsonOf(path, raw)
  return yield* asUpgradeCheck(path, value)
})

const parseState = Effect.fn("Store.parseState")(function* (path: string, raw: string) {
  return yield* asState(path, yield* jsonOf(path, raw))
})

const parseLayers = Effect.fn("Store.parseLayers")(function* (path: string, raw: string) {
  return yield* asLayers(path, yield* jsonOf(path, raw))
})

const parseRemarks = Effect.fn("Store.parseRemarks")(function* (path: string, raw: string) {
  return yield* asRemarks(path, yield* jsonOf(path, raw))
})

type Reader = (worktreePath: string) => Effect.Effect<BranchState, StoreUnreadable>
type Inbox = (worktreePath: string) => Effect.Effect<ReadonlyArray<Batch>, StoreUnreadable>
type Spoken = (worktreePath: string) => Effect.Effect<ReadonlyArray<StoredAnswer>, StoreUnreadable>

const idsIn = (batches: ReadonlyArray<Batch>): ReadonlyArray<string> =>
  batches.flatMap((batch) => batch.comments.map((one) => one.id))

const takes =
  (ids: ReadonlyArray<string>, at: string) =>
  (was: BranchState): BranchState => ({
    ...was,
    taken: { ...Object.fromEntries(ids.map((id) => [id, at])), ...was.taken },
  })

type Handing = "owed" | "new"

type Saver = (worktreePath: string, next: BranchState) => Effect.Effect<void, StoreUnwritable>
type Holder = <A, E, R>(
  worktreePath: string,
  work: Effect.Effect<A, E, R>,
) => Effect.Effect<A, E | StoreUnwritable, R>
type Listener = (worktreePath: string) => Effect.Effect<Option.Option<Listening>, StoreUnreadable>

type Handed = (
  worktreePath: string,
  handing: Handing,
) => Effect.Effect<ReadonlyArray<Batch>, StoreUnreadable>
type Marked = (
  worktreePath: string,
  at: string,
  handing: Handing,
) => Effect.Effect<ReadonlyArray<Batch>, StoreUnreadable | StoreUnwritable>

const handedOps = (state: Reader, inbox: Inbox, spoken: Spoken): Handed =>
  Effect.fn("Store.handedIn")(function* (worktreePath: string, handing: Handing) {
    const batches = yield* inbox(worktreePath)
    const current = yield* state(worktreePath)
    const answered = new Set((yield* spoken(worktreePath)).map((entry) => entry.comment))
    const taken = current.taken ?? {}
    const owed = (comment: StoredComment): boolean =>
      !answered.has(comment.id) &&
      !Object.hasOwn(current.settled, comment.id) &&
      !Object.hasOwn(current.removed, comment.id) &&
      (handing === "owed" || !Object.hasOwn(taken, comment.id))
    return batches.flatMap((batch) => {
      const comments = batch.comments.filter(owed)
      return comments.length === 0 ? [] : [{ id: batch.id, at: batch.at, head: batch.head, comments }]
    })
  })

const cursorOps = (handedIn: Handed, state: Reader, saveState: Saver, holdingState: Holder) => {
  const owedIn = (worktreePath: string) => handedIn(worktreePath, "owed")

  const marked = Effect.fn("Store.marked")(function* (worktreePath: string, at: string, handing: Handing) {
    const batches = yield* handedIn(worktreePath, handing)
    const ids = idsIn(batches)
    if (ids.length > 0) yield* saveState(worktreePath, takes(ids, at)(yield* state(worktreePath)))
    return batches
  })

  const take = Effect.fn("Store.take")(function* (worktreePath: string, at: string) {
    const seen = yield* handedIn(worktreePath, "owed")
    return seen.length === 0 ? seen : yield* holdingState(worktreePath, marked(worktreePath, at, "owed"))
  })

  return { take, marked, owed: owedIn }
}

const waitOps = (handedIn: Handed, marked: Marked, holdingState: Holder, listening: Listener) => {
  const heldBy = (worktreePath: string, wait: string): Effect.Effect<boolean, StoreUnreadable> =>
    Effect.map(listening(worktreePath), (found) => Option.isSome(found) && found.value.wait === wait)

  const markedFor = Effect.fn("Store.markedFor")(function* (worktreePath: string, at: string, wait: string) {
    if (!(yield* heldBy(worktreePath, wait))) return Option.none<ReadonlyArray<Batch>>()
    return Option.some(yield* marked(worktreePath, at, "new"))
  })

  const takeListening = Effect.fn("Store.takeListening")(function* (
    worktreePath: string,
    at: string,
    wait: string,
  ) {
    if (!(yield* heldBy(worktreePath, wait))) return Option.none<ReadonlyArray<Batch>>()
    const seen = yield* handedIn(worktreePath, "new")
    if (seen.length === 0) return Option.some(seen)
    return yield* holdingState(worktreePath, markedFor(worktreePath, at, wait))
  })

  return { takeListening }
}

const themeOps = (root: string) => {
  const path = themePath(root)
  const theme = readOptional(path)
  const saveTheme = (text: string) => wroteIfDifferent(path, text)
  const whileHoldingTheme = <A, E, R>(work: Effect.Effect<A, E, R>) =>
    Effect.gen(function* () {
      yield* ensureDir(root)
      return yield* alone(`${path}.lock`, STATE_LOCK, work)
    }).pipe(Effect.withSpan("Store.whileHoldingTheme"))
  return { theme, saveTheme, whileHoldingTheme }
}

const settingsOps = (root: string) => {
  const settings = Effect.gen(function* () {
    const path = settingsPath(root)
    const raw = yield* readOptional(path)
    return yield* Option.match(raw, {
      onNone: (): Effect.Effect<Settings, StoreUnreadable> => Effect.succeed({}),
      onSome: (text) => parseSettings(path, text),
    })
  }).pipe(Effect.withSpan("Store.settings"))

  const saveSettings = Effect.fn("Store.saveSettings")(function* (next: Settings) {
    const path = settingsPath(root)
    yield* ensureDir(root)
    yield* writeSettings(path, next)
  })

  return { settings, saveSettings }
}

const upgradeOps = (root: string) => {
  const upgradeCheck = Effect.gen(function* () {
    const path = upgradePath(root)
    const raw = yield* readOptional(path)
    return yield* Option.match(raw, {
      onNone: (): Effect.Effect<UpgradeCheck, StoreUnreadable> => Effect.succeed({}),
      onSome: (text) => parseUpgradeCheck(path, text),
    })
  }).pipe(Effect.withSpan("Store.upgradeCheck"))

  const saveUpgradeCheck = Effect.fn("Store.saveUpgradeCheck")(function* (next: UpgradeCheck) {
    const path = upgradePath(root)
    yield* ensureDir(root)
    yield* writeUpgradeCheck(path, next)
  })

  return { upgradeCheck, saveUpgradeCheck }
}

const reportOps = (root: string) =>
  Effect.fn("Store.saveReport")(function* (stamp: string, text: string) {
    const path = reportPath(root, stamp)
    yield* ensureDir(reportsDir(root))
    yield* wrote(path, text)
    return path
  })

type Identity = Git["Service"]

const branchKeyIn = Effect.fn("Store.branchKeyIn")(function* (git: Identity, worktreePath: string) {
  const [repo, head] = yield* Effect.all(
    [git.commonDirOf(worktreePath), git.headOf(worktreePath)],
    { concurrency: 2 },
  )
  return `${repo}#${head}`
})

export const branchKeyOf = Effect.fn("Store.branchKeyOf")(function* (worktreePath: string) {
  return yield* branchKeyIn(yield* Git, worktreePath)
})

const wasKeyOf = Effect.fn("Store.wasKeyOf")(function* (git: Identity, worktreePath: string) {
  return `${worktreePath}#${yield* git.headOf(worktreePath)}`
})

const there = (path: string): Effect.Effect<boolean> =>
  Effect.tryPromise({ try: () => stat(path), catch: damaged(path) }).pipe(
    Effect.map(() => true),
    Effect.catchTag("StoreUnreadable", () => Effect.succeed(false)),
  )

const moved = (from: string, to: string): Effect.Effect<void> =>
  Effect.tryPromise({ try: () => rename(from, to), catch: unwritable(to) }).pipe(
    Effect.catchTag("StoreUnwritable", () => Effect.void),
  )

const adopt = Effect.fn("Store.adopt")(function* (root: string, key: string, was: string) {
  const here = branchDir(root, key)
  if (yield* there(here)) return
  const older = branchDir(root, was)
  if (!(yield* there(older))) return
  yield* moved(older, here)
})

const SPLIT = "\u0000"

const ADOPT_SIZE = 256

const adopting = (root: string, git: Identity) =>
  Effect.fn("Store.adopting")(function* (mark: string) {
    const [key = "", worktreePath = ""] = mark.split(SPLIT)
    const was = yield* wasKeyOf(git, worktreePath)
    if (key !== was) yield* adopt(root, key, was)
    return key
  })

type Keys = Cache.Cache<string, string>

type KeyOf = (worktreePath: string) => Effect.Effect<string>

const keyIn = (adopted: Keys, git: Identity): KeyOf =>
  Effect.fn("Store.keyIn")(function* (worktreePath: string) {
    const key = yield* branchKeyIn(git, worktreePath)
    return yield* Cache.get(adopted, `${key}${SPLIT}${worktreePath}`)
  })

const answerOps = (root: string, keyOf: KeyOf) => {
  const answer = Effect.fn("Store.answer")(function* (worktreePath: string, entry: StoredAnswer) {
    const key = yield* keyOf(worktreePath)
    const path = outboxPath(root, key)
    yield* ensureDir(branchDir(root, key))
    yield* writeAnswer(path, entry)
  })

  const answers = Effect.fn("Store.answers")(function* (worktreePath: string) {
    const key = yield* keyOf(worktreePath)
    const path = outboxPath(root, key)
    const raw = yield* readOptional(path)
    return yield* Option.match(raw, {
      onNone: (): Effect.Effect<ReadonlyArray<StoredAnswer>, StoreUnreadable> => Effect.succeed([]),
      onSome: (text) => readLines(path, text, asAnswer),
    })
  })

  return { answer, answers }
}

const layersOps = (root: string, keyOf: KeyOf) => {
  const layers = Effect.fn("Store.layers")(function* (worktreePath: string) {
    const key = yield* keyOf(worktreePath)
    const path = layersPath(root, key)
    const raw = yield* readOptional(path)
    if (Option.isNone(raw)) return Option.none<StoredLayers>()
    return Option.some(yield* parseLayers(path, raw.value))
  })

  const saveLayers = Effect.fn("Store.saveLayers")(function* (
    worktreePath: string,
    next: StoredLayers,
  ) {
    const key = yield* keyOf(worktreePath)
    const path = layersPath(root, key)
    yield* ensureDir(branchDir(root, key))
    yield* writeLayers(path, next)
  })

  return { layers, saveLayers }
}

const remarksOps = (root: string, keyOf: KeyOf) => {
  const remarks = Effect.fn("Store.remarks")(function* (worktreePath: string) {
    const key = yield* keyOf(worktreePath)
    const path = remarksPath(root, key)
    const raw = yield* readOptional(path)
    if (Option.isNone(raw)) return Option.none<StoredRemarks>()
    return Option.some(yield* parseRemarks(path, raw.value))
  })

  const saveRemarks = Effect.fn("Store.saveRemarks")(function* (
    worktreePath: string,
    next: StoredRemarks,
  ) {
    const key = yield* keyOf(worktreePath)
    const path = remarksPath(root, key)
    yield* ensureDir(branchDir(root, key))
    yield* writeRemarks(path, next)
  })

  const whileHoldingRemarks = <A, E, R>(
    worktreePath: string,
    work: Effect.Effect<A, E, R>,
  ): Effect.Effect<A, E | StoreUnwritable, R> =>
    Effect.gen(function* () {
      const key = yield* keyOf(worktreePath)
      yield* ensureDir(branchDir(root, key))
      return yield* alone(`${remarksPath(root, key)}.lock`, DRAFTS_LOCK, work)
    }).pipe(Effect.withSpan("Store.whileHoldingRemarks"))

  return { remarks, saveRemarks, whileHoldingRemarks }
}

const inboxOps = (root: string, keyOf: KeyOf) => {
  const submit = Effect.fn("Store.submit")(function* (worktreePath: string, batch: Batch) {
    const key = yield* keyOf(worktreePath)
    const path = inboxPath(root, key)
    yield* ensureDir(branchDir(root, key))
    yield* writeBatch(path, batch)
  })

  const inbox = Effect.fn("Store.inbox")(function* (worktreePath: string) {
    const key = yield* keyOf(worktreePath)
    const path = inboxPath(root, key)
    const raw = yield* readOptional(path)
    return yield* Option.match(raw, {
      onNone: (): Effect.Effect<ReadonlyArray<Batch>, StoreUnreadable> => Effect.succeed([]),
      onSome: (text) => readLines(path, text, asBatch),
    })
  })

  return { submit, inbox }
}

type Waiting = {
  readonly tries: number
  readonly waitMs: number
  readonly staleMs: number
}

const STATE_LOCK: Waiting = { tries: 1200, waitMs: 25, staleMs: 30_000 }
const DRAFTS_LOCK: Waiting = { tries: 600, waitMs: 50, staleMs: 30_000 }

const held = (path: string): Effect.Effect<void, StoreUnwritable> =>
  Effect.tryPromise({
    try: () => writeFile(path, `${process.pid}`, { flag: "wx" }),
    catch: (cause) => new StoreUnwritable({ path, reason: String(cause) }),
  })

const stale = (path: string, waiting: Waiting): Effect.Effect<boolean> =>
  Effect.promise(() =>
    stat(path).then(
      (found) => Date.now() - found.mtimeMs > waiting.staleMs,
      () => false,
    ),
  )

const stolen = (
  path: string,
  waiting: Waiting,
  cause: StoreUnwritable,
): Effect.Effect<void, StoreUnwritable> =>
  Effect.flatMap(stale(path, waiting), (old) =>
    old
      ? Effect.flatMap(Effect.promise(() => rm(path, { force: true })), () => held(path))
      : Effect.fail(cause),
  )

const taken = (path: string, waiting: Waiting): Effect.Effect<void, StoreUnwritable> =>
  Effect.retry(
    held(path).pipe(Effect.catchTag("StoreUnwritable", (cause) => stolen(path, waiting, cause))),
    { times: waiting.tries, schedule: Schedule.spaced(waiting.waitMs) },
  )

const freed = (path: string): Effect.Effect<void> =>
  Effect.promise(() => rm(path, { force: true }))

const alone = <A, E, R>(
  path: string,
  waiting: Waiting,
  work: Effect.Effect<A, E, R>,
): Effect.Effect<A, E | StoreUnwritable, R> =>
  Effect.acquireUseRelease(taken(path, waiting), () => work, () => freed(path))

const watchOps = (root: string, keyOf: KeyOf) => {
  const watching = Effect.fn("Store.watching")(function* (worktreePath: string) {
    const key = yield* keyOf(worktreePath)
    const path = watchPath(root, key)
    const raw = yield* readOptional(path)
    if (Option.isNone(raw)) return Option.none<Watching>()
    const value = yield* jsonOf(path, raw.value)
    return Option.some(yield* asWatching(path, value))
  })

  const noteWatching = Effect.fn("Store.noteWatching")(function* (
    worktreePath: string,
    at: string,
  ) {
    const key = yield* keyOf(worktreePath)
    const path = watchPath(root, key)
    yield* ensureDir(branchDir(root, key))
    yield* wrote(path, JSON.stringify({ lookedAt: at }))
  })

  const listening = Effect.fn("Store.listening")(function* (worktreePath: string) {
    const key = yield* keyOf(worktreePath)
    const path = waitPath(root, key)
    const raw = yield* readOptional(path)
    if (Option.isNone(raw)) return Option.none<Listening>()
    const value = yield* jsonOf(path, raw.value)
    return Option.some(yield* asListening(path, value))
  })

  return { watching, noteWatching, listening }
}

const draftsOps = (root: string, keyOf: KeyOf) => {
  const drafts = Effect.fn("Store.drafts")(function* (worktreePath: string) {
    const key = yield* keyOf(worktreePath)
    const path = draftsPath(root, key)
    const raw = yield* readOptional(path)
    if (Option.isNone(raw)) return [] as ReadonlyArray<StoredDraft>
    const value = yield* jsonOf(path, raw.value)
    const stored = yield* asDrafts(path, value)
    return stored.drafts
  })

  const saveDrafts = Effect.fn("Store.saveDrafts")(function* (
    worktreePath: string,
    next: ReadonlyArray<StoredDraft>,
  ) {
    const key = yield* keyOf(worktreePath)
    const path = draftsPath(root, key)
    yield* ensureDir(branchDir(root, key))
    yield* writeDrafts(path, { version: DRAFTS_VERSION, drafts: next })
  })

  const whileHoldingDrafts = <A, E, R>(
    worktreePath: string,
    work: Effect.Effect<A, E, R>,
  ): Effect.Effect<A, E | StoreUnwritable, R> =>
    Effect.gen(function* () {
      const key = yield* keyOf(worktreePath)
      yield* ensureDir(branchDir(root, key))
      return yield* alone(`${draftsPath(root, key)}.lock`, DRAFTS_LOCK, work)
    }).pipe(Effect.withSpan("Store.whileHoldingDrafts"))

  return { drafts, saveDrafts, whileHoldingDrafts }
}

const stateOps = (root: string, keyOf: KeyOf) => {
  const state = Effect.fn("Store.state")(function* (worktreePath: string) {
    const key = yield* keyOf(worktreePath)
    const path = statePath(root, key)
    const raw = yield* readOptional(path)
    return yield* Option.match(raw, {
      onNone: (): Effect.Effect<BranchState, StoreUnreadable> => Effect.succeed(emptyBranchState),
      onSome: (text) => parseState(path, text),
    })
  })

  const saveState = Effect.fn("Store.saveState")(function* (
    worktreePath: string,
    next: BranchState,
  ) {
    const key = yield* keyOf(worktreePath)
    const path = statePath(root, key)
    yield* ensureDir(branchDir(root, key))
    yield* writeState(path, next)
  })

  const holdingState = <A, E, R>(
    worktreePath: string,
    work: Effect.Effect<A, E, R>,
  ): Effect.Effect<A, E | StoreUnwritable, R> =>
    Effect.gen(function* () {
      const key = yield* keyOf(worktreePath)
      yield* ensureDir(branchDir(root, key))
      return yield* alone(`${statePath(root, key)}.lock`, STATE_LOCK, work)
    }).pipe(Effect.withSpan("Store.holdingState"))

  const changeState = Effect.fn("Store.changeState")(function* (
    worktreePath: string,
    change: (was: BranchState) => BranchState,
  ) {
    yield* holdingState(worktreePath, under(worktreePath, change))
  })

  const under = Effect.fn("Store.under")(function* (
    worktreePath: string,
    change: (was: BranchState) => BranchState,
  ) {
    yield* saveState(worktreePath, change(yield* state(worktreePath)))
  })

  return { state, saveState, changeState, holdingState }
}

const makeStore = (root: string, git: Identity, keyOf: KeyOf): Shape => {
  const { submit, inbox } = inboxOps(root, keyOf)
  const { state, saveState, changeState, holdingState } = stateOps(root, keyOf)
  const talk = answerOps(root, keyOf)
  const watch = watchOps(root, keyOf)
  const handedIn = handedOps(state, inbox, talk.answers)
  const { marked, ...cursors } = cursorOps(handedIn, state, saveState, holdingState)
  const waits = waitOps(handedIn, marked, holdingState, watch.listening)
  const saveListener = Effect.fn("Store.saveListener")(function* (worktreePath: string, claim: Listening) {
    const key = yield* keyOf(worktreePath)
    yield* wrote(waitPath(root, key), JSON.stringify(claim))
  })
  const listen = (worktreePath: string, wait: string, since: string) =>
    holdingState(worktreePath, saveListener(worktreePath, { wait, since }))
  return {
    root,
    branchAt: git.headOf,
    submit,
    inbox,
    state,
    saveState,
    changeState,
    saveReport: reportOps(root),
    ...settingsOps(root),
    ...themeOps(root),
    ...upgradeOps(root),
    ...talk,
    ...layersOps(root, keyOf),
    ...remarksOps(root, keyOf),
    ...watch,
    listen,
    saveListener,
    whileHoldingListener: holdingState,
    waitingIds: (worktreePath) => Effect.map(handedIn(worktreePath, "new"), idsIn),
    ...draftsOps(root, keyOf),
    ...cursors,
    ...waits,
  }
}

const madeStore = Effect.fn("Store.make")(function* (root: string) {
  const git = yield* Git
  const adopted = yield* Cache.make({ capacity: ADOPT_SIZE, lookup: adopting(root, git) })
  return makeStore(root, git, keyIn(adopted, git))
})

export const storeAt = (root: string): Layer.Layer<Store, never, Git> =>
  Layer.effect(Store)(madeStore(root))
