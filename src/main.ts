import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { Cause, Effect, Layer, Option } from "effect"
import {
  addressing,
  around,
  bareIn,
  catalog,
  DOING_BY_DEFAULT,
  IdGivenTwice,
  nearestOption,
  onlyOk,
  optionsOf,
  SeveralIds,
  takesId,
  UnexpectedArgument,
  UnknownOption,
  worktreeAbove,
  type CommandSpec,
  choices,
  oneLine,
  knownIn,
  removedIn,
  retiredIn,
  renamedIn,
  RemovedOption,
  valuedIn,
  failure,
  fieldsOf,
  findCommand,
  fontFamilies,
  findUpgrade,
  sessionPath,
  openPane,
  MissingOption,
  narrow,
  strangeField,
  nearestCommand,
  numeric,
  layerAddress,
  spot,
  oneOf,
  onlyKnown,
  optionsFrom,
  required,
  seconds,
  text,
  verbsUnder,
  runUpgrade,
  type UpgradeFound,
  sayDone,
  SAY_SKILL_TOO,
  sayFound,
  UnknownCommand,
  UnknownField,
  upgradeReport,
  willUpgrade,
  Replies,
  serve,
  startPage,
  currentPage,
  installT3,
  notifyT3,
  t3Root,
  t3Session,
  pageEnded,
  restartPages,
  toStdout,
  fromStdin,
  Piped,
  type Options,
  type StartedPage,
} from "./cli/index.ts"
import {
  Branch,
  subscribe,
  Comment,
  Diff,
  Draft,
  Layers,
  InvalidTheme,
  MalformedLayers,
  Theme,
  Pull,
  Preference,
  Remark,
  Search,
  Thread,
  Vouch,
  type Between,
  type Showing,
} from "./review/index.ts"
import { banner, help, helpFor, helpUnder, usageOf, version } from "./cli/help.ts"
import { mcp } from "./mcp/index.ts"
import { GitLive, type Worktree } from "./service/git/index.ts"
import { SyntaxLive } from "./service/syntax/index.ts"
import { ForgeLive } from "./service/forge/index.ts"
import { branchDir, branchKeyOf, storeAt, defaultRoot } from "./service/store/index.ts"

const WAIT_UNIT = 1000

const answer = Effect.fn("Main.answer")(function* (options: Options, body: Record<string, unknown>) {
  const fields = fieldsOf(options)
  const strange = strangeField(body, fields)
  if (strange !== undefined) return yield* new UnknownField(strange)
  const narrowed = onlyOk(fields)
    ? {}
    : Object.fromEntries(Object.entries(body).map(([key, value]) => [key, narrow(value, fields)]))
  const replies = yield* Replies
  return yield* replies.say(JSON.stringify({ ok: true, ...narrowed }))
})

const worktreeIn = Effect.fn("Main.worktreeIn")(function* (options: Options) {
  return yield* Branch.find(yield* required(options, "repo"), yield* required(options, "branch"))
})

const basedIn = Effect.fn("Main.basedIn")(function* (options: Options) {
  return yield* Branch.find(yield* required(options, "repo"), yield* required(options, "branch"), options["base"])
})

const readingIn = Effect.fn("Main.readingIn")(function* (options: Options) {
  return yield* Branch.reading(
    yield* required(options, "repo"),
    yield* required(options, "branch"),
    options["base"],
  )
})

const worktreeNamed = Effect.fn("Main.worktreeNamed")(function* (options: Options) {
  return yield* Branch.worktreeAt(yield* required(options, "worktree"))
})

const commentIn = Effect.fn("Main.commentIn")(function* (
  worktree: Worktree,
  options: Options,
  name = "id",
) {
  return yield* Thread.idStarting(worktree, yield* required(options, name))
})

const draftIn = Effect.fn("Main.draftIn")(function* (worktree: Worktree, options: Options) {
  return yield* Draft.idStarting(worktree, yield* required(options, "id"))
})

const remarkIn = Effect.fn("Main.remarkIn")(function* (worktree: Worktree, options: Options) {
  return yield* Remark.idStarting(worktree, yield* required(options, "id"))
})

const stamp = (options: Options): string => options["at"] ?? new Date().toISOString()

const branchList = Effect.fn("Main.branchList")(function* (options: Options) {
  const branches = yield* Branch.list(yield* required(options, "repo"), options["base"])
  yield* answer(options, { branches })
})

const baseSet = Effect.fn("Main.baseSet")(function* (options: Options) {
  const report = yield* Branch.setBase(
    yield* required(options, "repo"),
    yield* worktreeIn(options),
    yield* required(options, "base"),
  )
  yield* answer(options, { base: report })
})

const baseClear = Effect.fn("Main.baseClear")(function* (options: Options) {
  const report = yield* Branch.clearBase(yield* required(options, "repo"), yield* worktreeIn(options))
  yield* answer(options, { base: report })
})

const rangeIn = Effect.fn("Main.rangeIn")(function* (options: Options, worktree: Worktree, range?: Between) {
  const file = yield* required(options, "file")
  if (options["from"] !== undefined || options["to"] !== undefined) {
    return yield* Diff.picked(worktree, {
      file,
      from: yield* spot(options, "from"),
      to: yield* spot(options, options["to"] === undefined ? "from" : "to"),
      range,
    })
  }
  return {
    file,
    start: yield* numeric(options, "start"),
    end: yield* numeric(options, "end"),
    side: yield* oneOf(options, "side", ["old", "new"] as const, "new"),
  }
})

const layerRange = Effect.fn("Main.layerRange")(function* (options: Options, worktree: Worktree) {
  if (options["layer"] === undefined) return undefined
  return Option.getOrUndefined(yield* Layers.rangeAt(worktree, yield* layerAddress(options, "layer")))
})

const commentSend = Effect.fn("Main.commentSend")(function* (options: Options) {
  const worktree = yield* basedIn(options)
  const range = yield* layerRange(options, worktree)
  const batch = yield* Comment.submit(worktree, {
    ...(yield* rangeIn(options, worktree, range)),
    body: yield* text(options, "body"),
    id: options["id"] ?? randomUUID(),
    at: stamp(options),
    range,
  })
  yield* answer(options, { batch })
})

const draftList = Effect.fn("Main.draftList")(function* (options: Options) {
  const drafts = yield* Draft.list(yield* worktreeIn(options))
  yield* answer(options, { drafts })
})

const draftAdd = Effect.fn("Main.draftAdd")(function* (options: Options) {
  const worktree = yield* basedIn(options)
  const range = yield* layerRange(options, worktree)
  const draft = yield* Draft.add(worktree, {
    ...(yield* rangeIn(options, worktree, range)),
    body: yield* text(options, "body"),
    id: options["id"] ?? randomUUID(),
    at: stamp(options),
    wroteBy: "agent",
    range,
  })
  yield* answer(options, { draft })
})

const draftEdit = Effect.fn("Main.draftEdit")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const draft = yield* Draft.edit(worktree, {
    id: yield* draftIn(worktree, options),
    body: yield* text(options, "body"),
    at: stamp(options),
    by: "agent",
  })
  yield* answer(options, { draft })
})

const draftDrop = Effect.fn("Main.draftDrop")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const dropped = yield* Draft.drop(worktree, yield* draftIn(worktree, options))
  yield* answer(options, { dropped })
})

const draftSend = Effect.fn("Main.draftSend")(function* (options: Options) {
  const dispatched = yield* Draft.dispatch(yield* required(options, "repo"), yield* worktreeIn(options))
  yield* answer(options, { dispatched })
})

const commentReply = Effect.fn("Main.commentReply")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const batch = yield* Comment.reply(worktree, {
    to: yield* commentIn(worktree, options, "to"),
    body: yield* text(options, "body"),
    id: options["id"] ?? randomUUID(),
    at: stamp(options),
  })
  yield* answer(options, { batch })
})

const NOTHING_WAITING =
  "No comment is waiting. Pass --wait <seconds> to block until a new one arrives, and answer what you collect with `adiff comment answer --worktree . --id <id> --body '…'`."

const WAIT_REPLACED =
  "A newer wait on this worktree took over, so this wait ended and handed over nothing. Leave this wait ended: the newer wait is the one listening."

const noteOn = (waited: Comment.Waited): Record<string, unknown> => {
  if (waited.replaced) return { replaced: true, hint: WAIT_REPLACED }
  return waited.comments.length === 0 ? { hint: NOTHING_WAITING } : {}
}

const commentTake = Effect.fn("Main.commentTake")(function* (options: Options) {
  const worktree = yield* required(options, "worktree")
  const wait = yield* seconds(options, "wait")
  const waited =
    wait > 0
      ? yield* Comment.awaitTaken(worktree, Date.now() + wait * WAIT_UNIT, randomUUID())
      : { comments: yield* Comment.take(worktree), replaced: false }
  const branch = yield* Branch.nameAt(worktree)
  yield* answer(options, { comments: waited.comments, branch, ...noteOn(waited) })
})

const commentAnswer = Effect.fn("Main.commentAnswer")(function* (options: Options) {
  const worktree = yield* worktreeNamed(options)
  const report = yield* Thread.answer(worktree, {
    id: yield* commentIn(worktree, options),
    body: yield* text(options, "body"),
    asks: options["question"] !== undefined,
    at: stamp(options),
    choices: yield* choices(options, "choice"),
  })
  yield* answer(options, { answered: report.answered })
})

const commentDoing = Effect.fn("Main.commentDoing")(function* (options: Options) {
  const worktree = yield* worktreeNamed(options)
  const report = yield* Thread.doing(worktree, {
    id: yield* commentIn(worktree, options),
    body: options["body"] === undefined ? DOING_BY_DEFAULT : yield* oneLine(options, "body"),
    at: stamp(options),
  })
  yield* answer(options, report)
})

const remarkList = Effect.fn("Main.remarkList")(function* (options: Options) {
  const remarks = yield* Remark.fetch(yield* required(options, "repo"), yield* readingIn(options))
  yield* answer(options, { remarks })
})

const remarkAccept = Effect.fn("Main.remarkAccept")(function* (options: Options) {
  const reading = yield* readingIn(options)
  const report = yield* Remark.accept(reading, {
    id: yield* remarkIn(reading.worktree, options),
    body: options["body"] === undefined ? undefined : yield* text(options, "body"),
    at: stamp(options),
    commentId: options["comment"] ?? randomUUID(),
  })
  yield* answer(options, report)
})

const remarkReply = Effect.fn("Main.remarkReply")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const report = yield* Remark.answer(
    yield* required(options, "repo"),
    worktree,
    yield* remarkIn(worktree, options),
    yield* text(options, "body"),
  )
  yield* answer(options, { answered: report.answered })
})

const remarkDismiss = Effect.fn("Main.remarkDismiss")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const report = yield* Remark.dismiss(worktree, yield* remarkIn(worktree, options), stamp(options))
  yield* answer(options, { dismissed: report.dismissed })
})

const remarkRestore = Effect.fn("Main.remarkRestore")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const report = yield* Remark.restore(worktree, yield* remarkIn(worktree, options))
  yield* answer(options, { restored: report.restored })
})

const commentList = Effect.fn("Main.commentList")(function* (options: Options) {
  const reading = yield* readingIn(options)
  const comments = yield* Layers.placeThreads(reading, yield* Thread.list(reading))
  yield* answer(options, {
    comments,
    counts: Thread.countsOf(comments),
    files: Thread.byFile(comments),
    lines: Thread.byLine(comments),
  })
})

const resolveRead = Effect.fn("Main.resolveRead")(function* (options: Options) {
  const report = yield* Thread.settleRead(yield* worktreeIn(options), stamp(options))
  yield* answer(options, { settled: report.settled })
})

const commentRead = Effect.fn("Main.commentRead")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const report = yield* Comment.markRead(worktree, yield* commentIn(worktree, options))
  yield* answer(options, { read: report.id, unread: report.unread })
})

const pullShow = Effect.fn("Main.pullShow")(function* (options: Options) {
  const pull = yield* Pull.show(yield* required(options, "repo"), yield* required(options, "branch"))
  yield* answer(options, { pull })
})

const baseList = Effect.fn("Main.baseList")(function* (options: Options) {
  const repo = yield* required(options, "repo")
  const branch = yield* required(options, "branch")
  const [refs, recent] = yield* Effect.all([Branch.refs(repo), Branch.recentBases(repo, branch)])
  const offered = new Set([branch, ...recent.map((one) => one.ref)])
  const rest = refs.filter((ref) => !offered.has(ref))
  yield* answer(options, { bases: [...recent, ...rest.map((ref) => ({ ref, said: "" }))] })
})

const branchSearch = Effect.fn("Main.branchSearch")(function* (options: Options) {
  const found = yield* Search.files(
    yield* readingIn(options),
    yield* required(options, "term"),
    "",
    options["changed"] === undefined ? "worktree" : "branch",
  )
  yield* answer(options, { matches: found.matches, counted: found.counted, left: found.left })
})

const layersAsk = Effect.fn("Main.layersAsk")(function* (options: Options) {
  const asked = yield* Layers.ask(yield* readingIn(options), {
    id: options["id"] ?? randomUUID(),
    at: stamp(options),
  })
  yield* answer(options, { asked: asked.asked })
})

const commentResolve = Effect.fn("Main.commentResolve")(function* (options: Options) {
  if (options["read"] !== undefined) return yield* resolveRead(options)
  const worktree = yield* worktreeIn(options)
  const report = yield* Thread.settle(worktree, yield* commentIn(worktree, options), stamp(options))
  return yield* answer(options, { settled: report.settled })
})

const commentRemove = Effect.fn("Main.commentRemove")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const report = yield* Thread.remove(worktree, yield* commentIn(worktree, options), stamp(options))
  yield* answer(options, { removed: report.removed })
})

const commentRestore = Effect.fn("Main.commentRestore")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const report = yield* Thread.restore(worktree, yield* commentIn(worktree, options))
  yield* answer(options, { restored: report.restored })
})

const commentReopen = Effect.fn("Main.commentReopen")(function* (options: Options) {
  const worktree = yield* worktreeIn(options)
  const report = yield* Thread.unsettle(worktree, yield* commentIn(worktree, options))
  yield* answer(options, { reopened: report.unsettled })
})

const vouched = Effect.fn("Main.vouched")(function* (options: Options) {
  const reading = yield* readingIn(options)
  const file = yield* required(options, "file")
  const marking = { blob: options["blob"], at: options["at"] }
  if (options["layer"] === undefined) return yield* Vouch.toggle(reading, file, marking)
  return yield* Layers.vouchAt(reading, file, yield* layerAddress(options, "layer"), marking)
})

const fileReview = Effect.fn("Main.fileReview")(function* (options: Options) {
  const report = yield* vouched(options)
  const layers = yield* Layers.view(yield* readingIn(options))
  yield* answer(options, {
    reviewed: report.vouched,
    total: report.total,
    ...Option.match(layers, { onNone: () => ({}), onSome: (found) => ({ layers: found }) }),
  })
})

const reviewStatus = Effect.fn("Main.reviewStatus")(function* (options: Options) {
  const reading = yield* readingIn(options)
  const report = yield* Vouch.progress(reading, yield* Layers.spansIn(reading))
  const stack = yield* Layers.stackProgress(reading)
  yield* answer(options, {
    reviewed: report.vouched,
    changed: report.changed,
    since: report.since,
    total: report.total,
    ...Option.match(stack, { onNone: () => ({}), onSome: (found) => ({ stack: found }) }),
  })
})

const documentAt = Effect.fn("Main.documentAt")(function* (source: string) {
  if (source === "-") return yield* (yield* Piped).text
  return yield* Effect.tryPromise({
    try: () => readFile(source, "utf8"),
    catch: (cause) => new MalformedLayers({ reason: String(cause) }),
  })
})

const layersSet = Effect.fn("Main.layersSet")(function* (options: Options) {
  const document = yield* documentAt(yield* required(options, "file"))
  const layers = yield* Layers.set(yield* worktreeNamed(options), document, stamp(options))
  yield* answer(options, { layers })
})

const layersShow = Effect.fn("Main.layersShow")(function* (options: Options) {
  const layers = yield* Layers.show(yield* worktreeNamed(options))
  yield* answer(options, { layers })
})

const patchShow = Effect.fn("Main.patchShow")(function* (options: Options) {
  const based = yield* Branch.basedAt(yield* required(options, "worktree"), options["base"])
  const showing: Showing = { file: options["file"], context: yield* around(options, "context") }
  const patch =
    options["layer"] === undefined
      ? yield* Layers.tagRows(based.worktree, yield* Diff.show(based, showing))
      : yield* Layers.patchOf(based, yield* layerAddress(options, "layer"), showing)
  yield* answer(options, { patch })
})

const patchSince = Effect.fn("Main.patchSince")(function* (options: Options) {
  const based = yield* Branch.basedAt(yield* required(options, "worktree"), options["base"])
  const showing: Pick<Showing, "context"> = { context: yield* around(options, "context") }
  const layer = options["layer"]
  if (layer !== undefined) {
    yield* answer(options, { file: yield* Layers.sinceAt(based, layer, yield* required(options, "file"), showing) })
    return
  }
  const shown = yield* Vouch.since(based, yield* required(options, "file"), showing)
  const file = yield* Layers.tagSince(based.worktree, shown)
  yield* answer(options, { file })
})

const themeList = (options: Options) => answer(options, { themes: Theme.list })

const themeShow = Effect.fn("Main.themeShow")(function* (options: Options) {
  yield* answer(options, { theme: yield* Theme.show() })
})

const themeFonts = Effect.fn("Main.themeFonts")(function* (options: Options) {
  yield* answer(options, { fonts: yield* fontFamilies() })
})

const themeSet = Effect.fn("Main.themeSet")(function* (options: Options) {
  const name = yield* required(options, "name")
  const value = yield* required(options, "value")
  yield* answer(options, { theme: yield* Theme.set(name, value) })
})

const themeApply = Effect.fn("Main.themeApply")(function* (options: Options) {
  const source = yield* required(options, "file")
  const raw = yield* documentAt(source).pipe(
    Effect.mapError((error) => new InvalidTheme({ name: "file", reason: error.reason })),
  )
  yield* answer(options, { theme: yield* Theme.apply(raw, options["if-missing"] !== undefined) })
})

const themeReset = Effect.fn("Main.themeReset")(function* (options: Options) {
  yield* answer(options, { theme: yield* Theme.reset(options["name"]) })
})

const configList = Effect.fn("Main.configList")(function* (options: Options) {
  yield* answer(options, { preferences: yield* Preference.list() })
})

const configGet = Effect.fn("Main.configGet")(function* (options: Options) {
  const preference = yield* Preference.read(yield* required(options, "name"))
  yield* answer(options, { preference })
})

const configSet = Effect.fn("Main.configSet")(function* (options: Options) {
  const name = yield* required(options, "name")
  const wanted = yield* Preference.parse(name, yield* required(options, "value"))
  yield* answer(options, { preference: yield* Preference.save(name, wanted) })
})

const reviewPane = Effect.fn("Main.reviewPane")(function* (options: Options) {
  const report = yield* openPane(
    yield* required(options, "repo"),
    options["branch"],
    options["base"],
  )
  yield* answer(options, { opened: report.opened, pane: report.pane, command: report.command })
})

const say = (line: string): Effect.Effect<void> =>
  Effect.sync(() => process.stdout.write(line))

const settledUpgrade = (found: UpgradeFound, check: boolean, ran: boolean): Effect.Effect<void> =>
  Effect.sync(() => {
    if (check || found.current === true || ran) return
    process.exitCode = 1
  })

const saidUpgrade = Effect.fn("Main.saidUpgrade")(function* (
  found: UpgradeFound,
  ran: boolean,
) {
  yield* say(`\n${sayDone(found, ran)}\n`)
  yield* say(`${SAY_SKILL_TOO}\n`)
})

const upgrade = Effect.fn("Main.upgrade")(function* (options: Options) {
  const check = options["check"] !== undefined
  const quiet = options["json"] !== undefined
  const found = yield* findUpgrade
  const upgrading = willUpgrade(found, check)
  if (!quiet) yield* say(`${sayFound(found, check)}\n${upgrading ? "\n" : ""}`)
  const ran = upgrading ? yield* runUpgrade(found, quiet) : false
  const failed = ran ? yield* restartPages(storeRoot()) : []
  if (quiet) {
    return yield* answer(options, { upgrade: upgradeReport(found, ran, check, failed) })
  }
  if (upgrading) yield* saidUpgrade(found, ran)
  if (failed.length > 0) {
    process.exitCode = 1
    process.stderr.write(`Could not restart adiff web on port ${failed.join(", ")}. Run adiff web again.\n`)
  }
  return yield* settledUpgrade(found, check, ran)
})

const web = Effect.fn("Main.web")(function* (options: Options) {
  const page = yield* startPage(storeRoot())
  if (options["json"] === undefined) yield* say(`${page.url}\n`)
  else yield* answer(options, { page: { url: page.url, port: page.port } })
  yield* waitForPage(page)
})

const waitForPage = Effect.fn("Main.waitForPage")(function* (page: StartedPage) {
  const code = yield* pageEnded(page)
  yield* Effect.sync(() => {
    process.exitCode = code
  })
})

const checkT3Fields = (options: Options, known: ReadonlyArray<string>) => {
  const field = fieldsOf(options).find((key) => key !== "ok" && !known.includes(key))
  return field === undefined ? Effect.void : Effect.fail(new UnknownField({ field, known }))
}

const t3Install = Effect.fn("Main.t3Install")(function* (options: Options) {
  yield* checkT3Fields(options, ["changed", "file"])
  yield* answer(options, { t3: yield* installT3(yield* t3Root()) })
})

const t3Listener = Effect.fn("Main.t3Listener")(function* (root: string) {
  const worktree = yield* Branch.worktreeAt(root)
  const session = yield* t3Session(worktree.path, worktree.branch)
  return yield* subscribe(worktree, session)
})

const t3Review = Effect.fn("Main.t3Review")(function* (options: Options) {
  const root = yield* t3Root()
  const running = yield* currentPage()
  const listener = options["listen"] === undefined ? undefined : yield* t3Listener(root)
  const link = (url: string) => say(`${url}/review?worktree=${encodeURIComponent(root)}\n`)
  if (running !== undefined) {
    yield* link(running)
    return yield* (listener?.watch ?? Effect.void)
  }
  const page = yield* startPage(storeRoot())
  yield* link(page.url)
  if (!listener) return yield* waitForPage(page)
  return yield* Effect.raceFirst(waitForPage(page), Effect.andThen(listener.watch, Effect.never))
})

const t3Send = Effect.fn("Main.t3Send")(function* (options: Options) {
  yield* checkT3Fields(options, ["sent", "unanswered"])
  const worktree = yield* Branch.worktreeAt(yield* t3Root())
  const unanswered = yield* Branch.unanswered(worktree)
  if (unanswered > 0) yield* notifyT3(worktree.path, worktree.branch)
  yield* answer(options, { t3: { sent: unanswered > 0, unanswered } })
})

const describe = Effect.fn("Main.describe")(function* (options: Options) {
  const wanted = options["command"]
  const asked = wanted === undefined || wanted === "true" ? undefined : wanted
  const found = asked === undefined ? undefined : findCommand(asked)
  if (asked !== undefined && found === undefined) {
    return yield* unknown(asked)
  }
  return yield* answer(options, { commands: found === undefined ? catalog : [found] })
})

const routes = {
  "branch list": branchList,
  "base set": baseSet,
  "base clear": baseClear,
  "comment send": commentSend,
  "comment reply": commentReply,
  "comment take": commentTake,
  "comment answer": commentAnswer,
  "comment doing": commentDoing,
  "comment list": commentList,
  "remark list": remarkList,
  "remark accept": remarkAccept,
  "remark reply": remarkReply,
  "remark dismiss": remarkDismiss,
  "remark restore": remarkRestore,
  "draft list": draftList,
  "draft add": draftAdd,
  "draft edit": draftEdit,
  "draft drop": draftDrop,
  "draft send": draftSend,
  "comment resolve": commentResolve,
  "comment read": commentRead,
  "pull show": pullShow,
  "base list": baseList,
  "branch search": branchSearch,
  "layers ask": layersAsk,
  "comment remove": commentRemove,
  "comment restore": commentRestore,
  "comment reopen": commentReopen,
  "theme list": themeList,
  "theme show": themeShow,
  "theme fonts": themeFonts,
  "theme set": themeSet,
  "theme apply": themeApply,
  "theme reset": themeReset,
  "config list": configList,
  "config get": configGet,
  "config set": configSet,
  "review pane": reviewPane,
  "review progress": reviewStatus,
  "layers set": layersSet,
  "layers show": layersShow,
  "patch show": patchShow,
  "patch since": patchSince,
  upgrade,
  web,
  "install t3": t3Install,
  "t3 review": t3Review,
  "t3 send": t3Send,
  describe,
} as const

const unknown = (name: string): UnknownCommand => {
  const verbs = verbsUnder(name)
  if (verbs.length > 0) return new UnknownCommand({ name, verbs })
  const didYouMean = nearestCommand(name)
  if (didYouMean === undefined) return new UnknownCommand({ name })
  const beside = verbsUnder(name.split(" ")[0] ?? "")
  return beside.length === 0
    ? new UnknownCommand({ name, didYouMean })
    : new UnknownCommand({ name, didYouMean, verbs: beside })
}

const byBranch = Effect.fn("Main.byBranch")(function* (options: Options, repo: string, branch: string) {
  return options["worktree"] !== undefined
    ? options
    : { ...options, worktree: (yield* Branch.find(repo, branch)).path }
})

const byHere = (options: Options, repo: string, branch: string) =>
  byBranch({ ...options, repo }, repo, branch)

const byWorktree = Effect.fn("Main.byWorktree")(function* (options: Options, worktree: string) {
  const found: Options = {
    ...options,
    repo: yield* Branch.repoOf(worktree),
    branch: yield* Branch.nameAt(worktree),
  }
  return found
})

const standingIn = Effect.fn("Main.standingIn")(function* (options: Options) {
  const standing = worktreeAbove(process.cwd())
  const branch = options["branch"]
  if (standing === undefined || options["repo"] !== undefined) {
    return yield* new MissingOption({ option: addressing[0]?.name ?? "worktree" })
  }
  return branch === undefined
    ? yield* byWorktree({ ...options, worktree: standing }, standing)
    : yield* byHere(options, yield* Branch.repoOf(standing), branch)
})

const addressOf = Effect.fn("Main.addressOf")(function* (name: string, options: Options) {
  if (findCommand(name)?.addresses !== "review") return options
  const repo = options["repo"]
  const branch = options["branch"]
  if (repo !== undefined && branch !== undefined) return yield* byBranch(options, repo, branch)
  const worktree = options["worktree"]
  return worktree === undefined ? yield* standingIn(options) : yield* byWorktree(options, worktree)
})

const RESUME_ADVICE = "Nothing has been opened here yet. Run `adiff review open --repo .` and pick a branch."

const resume = Effect.fn("Main.resume")(function* (options: Options) {
  const repo = options["repo"] ?? process.cwd()
  const found = yield* Branch.lastOpened(repo)
  if (options["check"] !== undefined) {
    return yield* answer(options, {
      resume: found === undefined ? {} : found,
      advice: found === undefined ? RESUME_ADVICE : "",
    })
  }
  if (found === undefined) {
    process.stderr.write(`${RESUME_ADVICE}\n`)
    return yield* Effect.sync(() => process.exit(3))
  }
  const { runTui } = yield* Effect.promise(() => import("./tui/index.ts"))
  return yield* runTui(repo, {
    sessionPath: Option.getOrUndefined(yield* sessionPath),
    branch: found.branch,
    base: options["base"],
  })
})

const dispatch = Effect.fn("Main.dispatch")(function* (name: string, given: Options) {
  const options = yield* addressOf(name, given)
  const route = Object.hasOwn(routes, name) ? routes[name as keyof typeof routes] : undefined
  if (route !== undefined) return yield* route(options)
  if (name === "file review") return yield* fileReview(options)
  if (name === "resume") return yield* resume(options)
  if (name === "review open") {
    const { runTui } = yield* Effect.promise(() => import("./tui/index.ts"))
    return yield* runTui(yield* required(options, "repo"), {
      sessionPath: Option.getOrUndefined(yield* sessionPath),
      branch: options["branch"],
      base: options["base"],
    })
  }
  return yield* unknown(name)
})

const wanting = (name: string) => (error: MissingOption) => {
  const command = findCommand(name)
  return command === undefined
    ? Effect.fail(error)
    : Effect.fail(
        new MissingOption({ option: error.option, command: command.name, usage: usageOf(command) }),
      )
}

const stillTaken = (name: string, options: Options): Effect.Effect<Options, RemovedOption> => {
  const removed = removedIn(name, Object.keys(options))
  if (removed !== undefined)
    return Effect.fail(new RemovedOption({ option: removed.option, command: name, reason: removed.reason }))
  const renames = renamedIn(name, Object.keys(options))
  const retired = new Set(retiredIn(name, Object.keys(options)))
  return Effect.succeed(
    Object.fromEntries(
      Object.entries(options).flatMap(([key, value]): ReadonlyArray<readonly [string, string]> => {
        const to = renames[key]
        if (to !== undefined) return [[to, value]]
        return retired.has(key) ? [] : [[key, value]]
      }),
    ),
  )
}

const strange = (command: CommandSpec) => (error: UnknownOption) => {
  const didYouMean = nearestOption(command, error.option)
  return Effect.fail(
    new UnknownOption({
      option: error.option,
      known: optionsOf(command),
      command: command.name,
      usage: usageOf(command),
      ...(didYouMean === undefined ? {} : { didYouMean }),
    }),
  )
}

const withBareId = Effect.fn("Main.withBareId")(function* (
  command: CommandSpec,
  options: Options,
  bare: ReadonlyArray<string>,
) {
  const [first] = bare
  if (first === undefined) return options
  if (!takesId(command)) {
    return yield* new UnexpectedArgument({ argument: first, command: command.name, usage: usageOf(command) })
  }
  if (bare.length > 1) return yield* new SeveralIds({ ids: bare, command: command.name })
  const id = options["id"]
  if (id !== undefined) return yield* new IdGivenTwice({ bare: first, id, command: command.name })
  const named: Options = { ...options, id: first }
  return named
})

const optionsAsked = Effect.fn("Main.optionsAsked")(function* (command: CommandSpec, args: ReadonlyArray<string>) {
  const rest = args.slice(command.name.split(" ").length)
  const valued = valuedIn(command.name)
  const kept = yield* stillTaken(command.name, optionsFrom(rest, valued))
  const options = yield* onlyKnown(kept, knownIn(command.name)).pipe(
    Effect.catchTag("UnknownOption", strange(command)),
  )
  return yield* withBareId(command, options, bareIn(rest, valued))
})

const run = (name: string, args: ReadonlyArray<string>) => {
  const command = findCommand(name)
  if (command === undefined) return Effect.fail(unknown(name))
  return optionsAsked(command, args).pipe(
    Effect.flatMap((options) => dispatch(name, options)),
    Effect.catchTag("MissingOption", wanting(name)),
  )
}

const leading = (argv: ReadonlyArray<string>): ReadonlyArray<string> => {
  const stop = argv.findIndex((token) => token.startsWith("-"))
  return stop === -1 ? argv : argv.slice(0, stop)
}

const nameOf = (argv: ReadonlyArray<string>): string => {
  const words = leading(argv)
  const pair = words.slice(0, 2).join(" ")
  if (findCommand(pair) !== undefined) return pair
  return words.length > 1 ? pair : (words[0] ?? "")
}

const storeRoot = (): string => process.env["ADIFF_ROOT"] ?? defaultRoot()

const folderOf = Effect.fn("Main.folderOf")(function* (args: ReadonlyArray<string>) {
  if (args.length === 1 && args[0] === "theme") return storeRoot()
  const options = yield* addressOf("comment list", optionsFrom(args, valuedIn("comment list")))
  const worktree = yield* Branch.find(yield* required(options, "repo"), yield* required(options, "branch"))
  return branchDir(storeRoot(), yield* branchKeyOf(worktree.path))
})

const serving = () => serve({ nameOf, run, folderOf })

const PACKAGED_SKILLS = fileURLToPath(new URL("../skills", import.meta.url))

const mcpServing = (options: Options) =>
  mcp(
    { nameOf, run, folderOf, pushed: Comment.pushed },
    {
      worktree: options["worktree"],
      push: options["push"] !== undefined,
      skills: PACKAGED_SKILLS,
      version: version(),
    },
  )

const argv = process.argv.slice(2)

const ASKS: Readonly<Record<string, () => string>> = {
  "--version": version,
  "-v": version,
  "--help": help,
  "-h": help,
}

const about = (words: ReadonlyArray<string>): string => {
  const noun = words[0] ?? ""
  return helpFor(words.slice(0, 2).join(" ")) ?? helpUnder(noun) ?? help()
}

const spoken = (given: ReadonlyArray<string>): string | undefined => {
  const words = leading(given)
  if (words.length === 0) {
    const asked = ASKS[given[0] ?? ""]
    return asked === undefined ? banner() : asked()
  }
  const [first, ...rest] = words
  if (first === "help") return rest.length === 0 ? help() : about(rest)
  return given.some((token) => token === "--help" || token === "-h") ? about(words) : undefined
}

const watched = (): boolean => process.stdout.isTTY && process.stdin.isTTY

const opening = argv.length === 0 && watched()

const said = opening ? undefined : spoken(argv)
if (said !== undefined) {
  process.stdout.write(`${said}\n`)
  process.exit(0)
}

const layer = Layer.mergeAll(ForgeLive, toStdout, fromStdin, storeAt(storeRoot()), SyntaxLive).pipe(
  Layer.provideMerge(GitLive),
)

const reportFailure = (cause: Cause.Cause<unknown>): Effect.Effect<void> =>
  Effect.sync(() => {
    const reported = failure(Cause.squash(cause))
    process.stderr.write(`${reported.line}\n`)
    process.exitCode = reported.exit
  })

const called = opening ? "review open" : nameOf(argv)

const startedAs = () => {
  if (called === "serve") return serving()
  if (called === "mcp")
    return onlyKnown(optionsFrom(argv.slice(1), valuedIn(called)), knownIn(called)).pipe(Effect.flatMap(mcpServing))
  return run(called, opening ? ["review", "open", "--repo", "."] : argv)
}

const started = startedAs()

Effect.runFork(
  started.pipe(
    Effect.provide(layer),
    Effect.catchCause(reportFailure),
  ),
)
