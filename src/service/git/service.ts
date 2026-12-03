import { readFile, realpath, stat } from "node:fs/promises"
import { join, resolve } from "node:path"
import { Cache, Context, Effect, Layer, Option } from "effect"
import { FileUnreadable, NotARepository } from "./error.ts"
import type { DiffStat, Pair, Version, Worktree } from "./model.ts"
import { gitOrEmpty, gitWithInput } from "./run.ts"

export const AT_ONCE = 8

const CACHE_SIZE = 256
const NAME_TTL = "5 minutes"
const FRESH_TTL = "3 seconds"
const SPLIT = "\u0000"

const DEFAULT_BRANCH_CANDIDATES = ["origin/master", "origin/main", "master", "main"]

const PLAIN_PATHS: ReadonlyArray<string> = ["-c", "core.quotepath=false"]

const STAT = /(\d+) files? changed(?:, (\d+) insertions?\(\+\))?(?:, (\d+) deletions?\(-\))?/

type Shape = {
  readonly worktrees: (repo: string, only?: string) => Effect.Effect<ReadonlyArray<Worktree>, NotARepository>
  readonly onBranch: (repo: string, branch: string) => Effect.Effect<OnBranch, NotARepository>
  readonly repoOf: (worktree: string) => Effect.Effect<string>
  readonly commonDirOf: (worktree: string) => Effect.Effect<string>
  readonly headOf: (worktree: string) => Effect.Effect<string>
  readonly realPathOf: (path: string) => Effect.Effect<string>
  readonly diff: (worktree: Worktree, context: number, only?: string) => Effect.Effect<string>
  readonly stat: (worktree: Worktree) => Effect.Effect<DiffStat>
  readonly source: (
    worktree: Worktree,
    path: string,
  ) => Effect.Effect<Option.Option<ReadonlyArray<string>>>
  readonly grep: (worktree: Worktree, term: string) => Effect.Effect<string>
  readonly generated: (
    worktree: Worktree,
    paths: ReadonlyArray<string>,
  ) => Effect.Effect<ReadonlySet<string>>
  readonly blob: (
    worktree: Worktree,
    path: string,
  ) => Effect.Effect<Option.Option<ReadonlyArray<string>>>
  readonly keep: (worktree: Worktree, paths: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<string>>
  readonly kept: (worktree: Worktree, blob: string) => Effect.Effect<Option.Option<string>>
  readonly between: (
    worktree: Worktree,
    from: string,
    to: string,
    context: number,
  ) => Effect.Effect<string>
  readonly betweenUnpaired: (
    worktree: Worktree,
    from: string,
    to: string,
    context: number,
  ) => Effect.Effect<string>
  readonly defaultBranch: (repo: string) => Effect.Effect<string>
  readonly stackParent: (repo: string, branch: string) => Effect.Effect<string>
  readonly refs: (repo: string) => Effect.Effect<ReadonlyArray<string>>
  readonly commits: (
    repo: string,
    branch: string,
    most: number,
  ) => Effect.Effect<ReadonlyArray<Commit>>
  readonly resolves: (repo: string, ref: string) => Effect.Effect<boolean>
  readonly commitOf: (path: string, ref: string) => Effect.Effect<Option.Option<string>>
  readonly lastChange: (worktree: Worktree, ref: string, path: string) => Effect.Effect<Option.Option<string>>
  readonly fileAt: (
    worktree: Worktree,
    commit: string,
    path: string,
  ) => Effect.Effect<Option.Option<ReadonlyArray<string>>>
  readonly sharedWith: (repo: string, branch: string, ref: string) => Effect.Effect<string>
  readonly paired: (
    worktree: Worktree,
    gone: ReadonlyArray<Version>,
    added: ReadonlyArray<Version>,
  ) => Effect.Effect<ReadonlyArray<Pair>>
}

export class Git extends Context.Service<Git, Shape>()("adiff/Git") {}

const parseStat = (raw: string): DiffStat => {
  const matched = STAT.exec(raw)
  return {
    files: Number(matched?.[1] ?? 0),
    added: Number(matched?.[2] ?? 0),
    removed: Number(matched?.[3] ?? 0),
  }
}

type Entry = { path: string; branch: string; head: string; detached: boolean }

const readEntries = (porcelain: string): ReadonlyArray<Entry> => {
  const entries: Array<Entry> = []
  for (const line of porcelain.split("\n")) {
    if (line.startsWith("worktree ")) {
      entries.push({ path: line.slice("worktree ".length), branch: "", head: "", detached: false })
    }
    const current = entries.at(-1)
    if (current === undefined) continue
    if (line.startsWith("branch ")) current.branch = line.slice("branch ".length).replace("refs/heads/", "")
    if (line.startsWith("HEAD ")) current.head = line.slice("HEAD ".length)
    if (line === "detached") current.detached = true
  }
  return entries
}

const verifiedIn = (repo: string, candidate: string): Effect.Effect<boolean> =>
  Effect.map(gitOrEmpty(repo, ["rev-parse", "--verify", candidate]), (said) => said.trim().length > 0)

const findDefaultBranch = Effect.fn("Git.findDefaultBranch")(function* (repo: string) {
  const [symbolic, verified] = yield* Effect.all(
    [
      gitOrEmpty(repo, ["symbolic-ref", "refs/remotes/origin/HEAD"]),
      Effect.forEach(DEFAULT_BRANCH_CANDIDATES, (candidate) => verifiedIn(repo, candidate), {
        concurrency: "unbounded",
      }),
    ],
    { concurrency: 2 },
  )
  if (symbolic.trim().length > 0) return symbolic.trim().replace("refs/remotes/", "")
  return DEFAULT_BRANCH_CANDIDATES.find((_, at) => verified[at] === true) ?? "HEAD"
})

const partsOf = (key: string): ReadonlyArray<string> => key.split(SPLIT)

const findMergeBase = Effect.fn("Git.mergeBase")(function* (key: string) {
  const [path = "", base = ""] = partsOf(key)
  return (yield* gitOrEmpty(path, ["merge-base", base, "HEAD"])).trim()
})

type Caches = {
  readonly baseName: Cache.Cache<string, string>
  readonly mergeBase: Cache.Cache<string, string>
  readonly parent: Cache.Cache<string, string>
  readonly resolved: Cache.Cache<string, boolean>
  readonly repos: Cache.Cache<string, string>
  readonly shared: Cache.Cache<string, string>
  readonly fixed: Map<string, string>
  readonly texts: KeptTexts
  readonly commons: Cache.Cache<string, string>
  readonly tips: Map<string, Tip>
}

type Tip = { readonly sign: string; readonly commit: string }

type KeptTexts = { readonly texts: Map<string, string>; size: number }

export type OnBranch = { readonly found: Option.Option<Worktree>; readonly known: ReadonlyArray<string> }

const branchNamed = (entry: Entry): string => (entry.detached ? `(detached ${entry.head.slice(0, 8)})` : entry.branch)

const toWorktree = Effect.fn("Git.toWorktree")(function* (
  caches: Caches,
  entry: Entry,
  base: string,
  own: boolean,
) {
  const mergeBase = yield* Cache.get(caches.mergeBase, `${entry.path}${SPLIT}${base}`)
  return {
    path: entry.path,
    branch: branchNamed(entry),
    head: entry.head.slice(0, 8),
    base: mergeBase.slice(0, 8),
    detached: entry.detached,
    own,
  } satisfies Worktree
})

const branchTips = Effect.fn("Git.branchTips")(function* (repo: string) {
  const raw = yield* gitOrEmpty(repo, [
    "for-each-ref",
    "--format=%(objectname) %(refname:short)",
    "refs/heads",
  ])
  const tips = new Map<string, Array<string>>()
  for (const line of raw.split("\n")) {
    const [sha, ...rest] = line.trim().split(" ")
    const name = rest.join(" ")
    if (sha === undefined || sha.length === 0 || name.length === 0) continue
    const held = tips.get(sha)
    if (held === undefined) tips.set(sha, [name])
    else held.push(name)
  }
  return tips
})

const findParent = Effect.fn("Git.parentOf")(function* (key: string) {
  const [repo = "", branch = "", fallback = ""] = partsOf(key)
  const own = (yield* gitOrEmpty(repo, ["rev-list", `${fallback}..${branch}`]))
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  if (own[0] === undefined) return fallback
  const tips = yield* branchTips(repo)
  const found = own
    .slice(1)
    .flatMap((sha) => tips.get(sha) ?? [])
    .find((name) => name !== branch)
  return found ?? fallback
})

const splitLines = (text: string): ReadonlyArray<string> => text.split("\n")

const absent = Effect.succeed(Option.none<string>())

const readText = Effect.fn("Git.readText")(function* (absolute: string, path: string) {
  return yield* Effect.tryPromise({
    try: () => readFile(absolute, "utf8"),
    catch: (cause) => new FileUnreadable({ path, reason: String(cause) }),
  }).pipe(Effect.map(Option.some), Effect.catchTag("FileUnreadable", () => absent))
})

const settled = (path: string): Effect.Effect<string> =>
  Effect.promise(() => realpath(path).catch(() => resolve(path)))

const seenAs = Effect.fn("Git.seenAs")(function* (
  caches: Caches,
  entry: Entry,
  base: string,
  opened: string,
) {
  const path = yield* settled(entry.path)
  return yield* toWorktree(caches, entry, base, path === opened)
})

const isAt = (only: string | undefined) => (entry: Entry) =>
  only === undefined ? Effect.succeed(true) : Effect.map(settled(entry.path), (path) => path === only)

const listWorktrees = Effect.fn("Git.worktrees")(function* (caches: Caches, repo: string, only?: string) {
  const porcelain = yield* gitOrEmpty(repo, ["worktree", "list", "--porcelain"])
  if (porcelain.trim().length === 0) return yield* new NotARepository({ path: repo })
  const base = yield* Cache.get(caches.baseName, repo)
  const entries = yield* Effect.filter(readEntries(porcelain), isAt(only), { concurrency: AT_ONCE })
  const opened = yield* settled(repo)
  const read = (entry: Entry) => seenAs(caches, entry, base, opened)
  return yield* Effect.forEach(entries, read, { concurrency: AT_ONCE })
})

const listOnBranch = Effect.fn("Git.onBranch")(function* (caches: Caches, repo: string, branch: string) {
  const porcelain = yield* gitOrEmpty(repo, ["worktree", "list", "--porcelain"])
  if (porcelain.trim().length === 0) return yield* new NotARepository({ path: repo })
  const entries = readEntries(porcelain)
  const entry = entries.find((one) => branchNamed(one) === branch)
  const known = entries.map(branchNamed)
  if (entry === undefined) return { found: Option.none<Worktree>(), known } satisfies OnBranch
  const base = yield* Cache.get(caches.baseName, repo)
  const found = yield* seenAs(caches, entry, base, yield* settled(repo))
  return { found: Option.some(found), known } satisfies OnBranch
})

const readDiff = Effect.fn("Git.diff")(function* (
  worktree: Worktree,
  context: number,
  only?: string,
) {
  const target = worktree.base.length > 0 ? worktree.base : "HEAD"
  const scope = only === undefined ? [] : ["--", only]
  return yield* gitOrEmpty(worktree.path, [...PLAIN_PATHS, "diff", `-U${context}`, target, ...scope])
})

const readStat = Effect.fn("Git.stat")(function* (worktree: Worktree) {
  const raw = yield* gitOrEmpty(worktree.path, ["diff", "--shortstat", worktree.base])
  return parseStat(raw)
})

const readSource = Effect.fn("Git.source")(function* (worktree: Worktree, path: string) {
  const text = yield* readText(join(worktree.path, path), path)
  return Option.map(text, splitLines)
})

const readBlob = Effect.fn("Git.blob")(function* (worktree: Worktree, path: string) {
  const target = worktree.base.length > 0 ? worktree.base : "HEAD"
  const raw = yield* gitOrEmpty(worktree.path, ["show", `${target}:${path}`])
  return raw.length === 0 ? Option.none<ReadonlyArray<string>>() : Option.some(splitLines(raw))
})

export const NO_CONTENT = "/dev/null"

const keepContent = Effect.fn("Git.keep")(function* (worktree: Worktree, paths: ReadonlyArray<string>) {
  if (paths.length === 0) return []
  const said = yield* gitOrEmpty(worktree.path, ["hash-object", "-w", "--", ...paths])
  return said.split("\n").map((line) => line.trim()).filter((line) => line.length > 0)
})

const findKept = Effect.fn("Git.kept")(function* (worktree: Worktree, blob: string) {
  if (blob.length === 0) return Option.none<string>()
  const named = blob.includes(":") ? blob : `${blob}^{blob}`
  const said = yield* gitOrEmpty(worktree.path, ["rev-parse", "--verify", "--quiet", named])
  const found = said.trim()
  return found.length === 0 ? Option.none<string>() : Option.some(found)
})

const readBetween = Effect.fn("Git.between")(function* (
  worktree: Worktree,
  from: string,
  to: string,
  context: number,
) {
  return yield* gitOrEmpty(worktree.path, [...PLAIN_PATHS, "diff", `-U${context}`, from, to])
})

const readBetweenUnpaired = Effect.fn("Git.betweenUnpaired")(function* (
  worktree: Worktree,
  from: string,
  to: string,
  context: number,
) {
  return yield* gitOrEmpty(worktree.path, [...PLAIN_PATHS, "diff", "--no-renames", `-U${context}`, from, to])
})

const readGrep = Effect.fn("Git.grep")(function* (worktree: Worktree, term: string) {
  return yield* gitOrEmpty(worktree.path, [
    "grep",
    "--no-color",
    "-n",
    "-I",
    "-F",
    "-i",
    "-w",
    "-e",
    term,
  ])
})

const GENERATED_SAID = ": linguist-generated: "

const markedGenerated = (line: string): ReadonlyArray<string> => {
  const at = line.lastIndexOf(GENERATED_SAID)
  if (at === -1) return []
  const value = line.slice(at + GENERATED_SAID.length).trim()
  return value === "unspecified" || value === "unset" || value === "false" ? [] : [line.slice(0, at)]
}

const readGenerated = Effect.fn("Git.generated")(function* (
  worktree: Worktree,
  paths: ReadonlyArray<string>,
) {
  if (paths.length === 0) return new Set<string>()
  const raw = yield* gitOrEmpty(worktree.path, [
    ...PLAIN_PATHS,
    "check-attr",
    "linguist-generated",
    "--",
    ...paths,
  ])
  return new Set(raw.split("\n").flatMap(markedGenerated))
})

const askRepo = Effect.fn("Git.askRepo")(function* (worktree: string) {
  const common = yield* gitOrEmpty(worktree, [
    "rev-parse",
    "--path-format=absolute",
    "--git-common-dir",
  ])
  const trimmed = common.trim()
  return trimmed.length === 0 ? resolve(worktree) : resolve(trimmed, "..")
})

const LINKED_GIT_DIR = /^gitdir:\s*(.+)$/m
const HEAD_REF = /^ref:\s*refs\/heads\/(.+)$/

const gitDirOf = Effect.fn("Git.gitDirOf")(function* (worktree: string) {
  const own = join(worktree, ".git")
  const file = yield* readText(own, ".git")
  if (Option.isNone(file)) return own
  const linked = LINKED_GIT_DIR.exec(file.value)?.[1]
  return linked === undefined ? own : linked.trim()
})

const findCommonDir = Effect.fn("Git.commonDirOf")(function* (worktree: string) {
  const dir = yield* gitDirOf(worktree)
  const file = yield* readText(join(dir, "commondir"), "commondir")
  return Option.match(file, { onNone: () => dir, onSome: (raw) => resolve(dir, raw.trim()) })
})

const readHead = Effect.fn("Git.headOf")(function* (worktree: string) {
  const dir = yield* gitDirOf(worktree)
  const file = yield* readText(join(dir, "HEAD"), "HEAD")
  if (Option.isNone(file)) return ""
  const raw = file.value.trim()
  return HEAD_REF.exec(raw)?.[1] ?? raw
})

const REFS_MOST = 200

export type Commit = { readonly sha: string; readonly said: string }

const readCommits = Effect.fn("Git.commits")(function* (
  repo: string,
  branch: string,
  most: number,
) {
  const said = yield* gitOrEmpty(repo, [
    "log",
    `--max-count=${most}`,
    "--format=%h%x09%s",
    branch,
    "--",
  ])
  return said
    .split("\n")
    .map((line) => line.split("\t"))
    .flatMap(([sha, subject]) =>
      sha === undefined || sha.trim().length === 0
        ? []
        : [{ sha: sha.trim(), said: (subject ?? "").trim() }],
    )
})

const readRefs = Effect.fn("Git.refs")(function* (repo: string) {
  const said = yield* gitOrEmpty(repo, [
    "for-each-ref",
    "--sort=-committerdate",
    `--count=${REFS_MOST}`,
    "--format=%(refname:short)",
    "refs/heads",
    "refs/remotes",
  ])
  return said
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.endsWith("/HEAD"))
})

const refResolves = Effect.fn("Git.resolves")(function* (asked: string) {
  const [repo = "", ref = ""] = asked.split(SPLIT)
  const found = yield* gitOrEmpty(repo, ["rev-parse", "--verify", `${ref}^{commit}`])
  return found.trim().length > 0
})

const findCommit = Effect.fn("Git.commitOf")(function* (path: string, ref: string) {
  if (ref.length === 0 || ref.startsWith("-")) return Option.none<string>()
  const found = (yield* gitOrEmpty(path, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])).trim()
  return found.length === 0 ? Option.none<string>() : Option.some(found)
})

const findLastChange = Effect.fn("Git.lastChange")(function* (worktree: Worktree, ref: string, path: string) {
  if (ref.length === 0 || ref.startsWith("-")) return Option.none<string>()
  const found = (yield* gitOrEmpty(worktree.path, ["log", "-1", "--format=%H", ref, "--", path])).trim()
  return found.length === 0 ? Option.none<string>() : Option.some(found)
})

const readFileAt = Effect.fn("Git.fileAt")(function* (worktree: Worktree, commit: string, path: string) {
  const raw = yield* gitOrEmpty(worktree.path, ["show", `${commit}:${path}`])
  return raw.length === 0 ? Option.none<ReadonlyArray<string>>() : Option.some(splitLines(raw))
})

const GONE = "gone"

const ADDED = "added"

const treeOf = (worktree: Worktree, side: string, versions: ReadonlyArray<Version>) =>
  gitWithInput(
    worktree.path,
    ["mktree"],
    versions.map((version, at) => `100644 blob ${version.blob}\t${side}${String(at)}\n`).join(""),
  ).pipe(Effect.map((said) => said.trim()))

const pathAt = (versions: ReadonlyArray<Version>, side: string, name: string): string | undefined =>
  name.startsWith(side) ? versions[Number(name.slice(side.length))]?.path : undefined

const pairsIn = (said: string, gone: ReadonlyArray<Version>, added: ReadonlyArray<Version>): ReadonlyArray<Pair> => {
  const words = said.split("\0")
  return words.flatMap((word, at): ReadonlyArray<Pair> => {
    if (!word.startsWith("R")) return []
    const from = pathAt(gone, GONE, words[at + 1] ?? "")
    const to = pathAt(added, ADDED, words[at + 2] ?? "")
    return from === undefined || to === undefined ? [] : [{ from, to }]
  })
}

const findPaired = Effect.fn("Git.paired")(function* (
  worktree: Worktree,
  gone: ReadonlyArray<Version>,
  added: ReadonlyArray<Version>,
) {
  if (gone.length === 0 || added.length === 0) return []
  const before = yield* treeOf(worktree, GONE, gone)
  const after = yield* treeOf(worktree, ADDED, added)
  const said = yield* gitOrEmpty(worktree.path, ["diff-tree", "-r", "-M", "--name-status", "-z", before, after])
  return pairsIn(said, gone, added)
}, Effect.catchTag("GitCommandFailed", () => Effect.succeed<ReadonlyArray<Pair>>([])))

const pairedOnce =
  (caches: Caches) =>
  (worktree: Worktree, gone: ReadonlyArray<Version>, added: ReadonlyArray<Version>): Effect.Effect<ReadonlyArray<Pair>> => {
    const blobs = [...gone, ...added].map((version) => version.blob)
    if (!blobs.every((blob) => FULL_OBJECT.test(blob))) return findPaired(worktree, gone, added)
    const key = ["paired", worktree.path, JSON.stringify([gone, added])].join(SPLIT)
    const known = caches.fixed.get(key)
    if (known !== undefined) return Effect.succeed(JSON.parse(known) as ReadonlyArray<Pair>)
    return Effect.tap(findPaired(worktree, gone, added), (pairs) =>
      Effect.sync(() => {
        if (caches.fixed.size < FIXED_KEPT) caches.fixed.set(key, JSON.stringify(pairs))
      }),
    )
  }

const sharedCommit = Effect.fn("Git.sharedWith")(function* (asked: string) {
  const [repo = "", branch = "", ref = ""] = asked.split(SPLIT)
  return (yield* gitOrEmpty(repo, ["merge-base", branch, ref])).trim()
})

const makeCaches = Effect.fn("Git.caches")(function* () {
  const baseName = yield* Cache.make({
    capacity: CACHE_SIZE,
    timeToLive: NAME_TTL,
    lookup: findDefaultBranch,
  })
  const mergeBase = yield* Cache.make({
    capacity: CACHE_SIZE,
    timeToLive: FRESH_TTL,
    lookup: findMergeBase,
  })
  const parent = yield* Cache.make({
    capacity: CACHE_SIZE,
    timeToLive: FRESH_TTL,
    lookup: findParent,
  })
  const resolved = yield* Cache.make({
    capacity: CACHE_SIZE,
    timeToLive: FRESH_TTL,
    lookup: refResolves,
  })
  const shared = yield* Cache.make({ capacity: CACHE_SIZE, timeToLive: FRESH_TTL, lookup: sharedCommit })
  const repos = yield* Cache.make({ capacity: CACHE_SIZE, timeToLive: NAME_TTL, lookup: askRepo })
  const commons = yield* Cache.make({ capacity: CACHE_SIZE, timeToLive: NAME_TTL, lookup: findCommonDir })
  return {
    baseName,
    mergeBase,
    parent,
    resolved,
    shared,
    repos,
    fixed: new Map<string, string>(),
    texts: { texts: new Map<string, string>(), size: 0 },
    commons,
    tips: new Map<string, Tip>(),
  } satisfies Caches
})

const FULL_OBJECT = /^[0-9a-f]{40}$/

const FIXED_KEPT = 50_000

const FIXED_PATH = /^[0-9a-f]{40}:/

const TEXTS_KEPT = 64 * 1024 * 1024

const NAMED_OBJECT = /^[0-9a-f]{7,40}$/

const isFixed = (...objects: ReadonlyArray<string>): boolean => objects.every((one) => NAMED_OBJECT.test(one))

const keepText = (kept: KeptTexts, key: string, text: string): void => {
  if (text.length === 0 || text.length > TEXTS_KEPT / 8) return
  kept.texts.set(key, text)
  kept.size += text.length
  for (const [oldest, dropped] of kept.texts) {
    if (kept.size <= TEXTS_KEPT) break
    kept.texts.delete(oldest)
    kept.size -= dropped.length
  }
}

const rememberedText = (kept: KeptTexts, key: string, read: Effect.Effect<string>): Effect.Effect<string> => {
  const known = kept.texts.get(key)
  if (known !== undefined) return Effect.succeed(known)
  return Effect.tap(read, (text) => Effect.sync(() => keepText(kept, key, text)))
}

const betweenOnce =
  (caches: Caches, read: typeof readBetween, named: string) =>
  (worktree: Worktree, from: string, to: string, context: number) =>
    isFixed(from, to)
      ? rememberedText(
          caches.texts,
          [named, worktree.path, from, to, String(context)].join(SPLIT),
          read(worktree, from, to, context),
        )
      : read(worktree, from, to, context)

const sharedOnce = (caches: Caches) => (repo: string, branch: string, ref: string) => {
  const key = `${repo}${SPLIT}${branch}${SPLIT}${ref}`
  if (!isFixed(branch, ref)) return Cache.get(caches.shared, key)
  const known = caches.fixed.get(`shared${SPLIT}${key}`)
  if (known !== undefined) return Effect.succeed(known)
  return Effect.tap(Cache.get(caches.shared, key), (met) =>
    Effect.sync(() => {
      if (met.length > 0 && caches.fixed.size < FIXED_KEPT) caches.fixed.set(`shared${SPLIT}${key}`, met)
    }),
  )
}

const remembered = (
  fixed: Map<string, string>,
  key: string,
  find: Effect.Effect<Option.Option<string>>,
): Effect.Effect<Option.Option<string>> => {
  const known = fixed.get(key)
  if (known !== undefined) return Effect.succeed(Option.some(known))
  return Effect.tap(find, (found) =>
    Effect.sync(() => {
      if (Option.isSome(found) && fixed.size < FIXED_KEPT) fixed.set(key, found.value)
    }),
  )
}

const keptOnce = (caches: Caches) => (worktree: Worktree, blob: string) =>
  FULL_OBJECT.test(blob) || FIXED_PATH.test(blob)
    ? remembered(caches.fixed, `blob${SPLIT}${worktree.path}${SPLIT}${blob}`, findKept(worktree, blob))
    : findKept(worktree, blob)

const BRANCH_NAME = /^(?!-)(?!.*HEAD)[\w./-]+$/u

const REF_FILES: ReadonlyArray<string> = ["refs/", "refs/tags/", "refs/heads/", "refs/remotes/"]

const TIPS_KEPT = 5000

const UNSTAMPED = "none"

const stamped = (file: string): Effect.Effect<string> =>
  Effect.promise(() =>
    stat(file, { bigint: true }).then(
      (found) => `${String(found.mtimeNs)}:${String(found.ino)}`,
      () => UNSTAMPED,
    ),
  )

const refSign = Effect.fn("Git.refSign")(function* (common: string, ref: string) {
  const files = [...REF_FILES.map((prefix) => join(common, `${prefix}${ref}`)), join(common, "packed-refs")]
  return yield* Effect.forEach(files, stamped, { concurrency: AT_ONCE })
})

const tipOnce = Effect.fn("Git.tipOnce")(function* (caches: Caches, path: string, ref: string) {
  const signs = yield* refSign(yield* Cache.get(caches.commons, path), ref)
  if (signs.every((sign) => sign === UNSTAMPED)) return yield* findCommit(path, ref)
  const sign = signs.join("|")
  const key = `${path}${SPLIT}${ref}`
  const known = caches.tips.get(key)
  if (known?.sign === sign) return Option.some(known.commit)
  const found = yield* findCommit(path, ref)
  caches.tips.delete(key)
  if (Option.isSome(found) && caches.tips.size < TIPS_KEPT) caches.tips.set(key, { sign, commit: found.value })
  return found
})

const commitOnce = (caches: Caches) => (path: string, ref: string) => {
  if (FULL_OBJECT.test(ref)) return remembered(caches.fixed, `commit${SPLIT}${path}${SPLIT}${ref}`, findCommit(path, ref))
  return BRANCH_NAME.test(ref) ? tipOnce(caches, path, ref) : findCommit(path, ref)
}

const shapeWith = (caches: Caches): Shape => ({
  worktrees: (repo: string, only?: string) => listWorktrees(caches, repo, only),
  onBranch: (repo: string, branch: string) => listOnBranch(caches, repo, branch),
  repoOf: (worktree: string) => Cache.get(caches.repos, worktree),
  commonDirOf: findCommonDir,
  realPathOf: settled,
  headOf: readHead,
  diff: readDiff,
  stat: readStat,
  source: readSource,
  blob: readBlob,
  keep: keepContent,
  kept: keptOnce(caches),
  between: betweenOnce(caches, readBetween, "between"),
  betweenUnpaired: betweenOnce(caches, readBetweenUnpaired, "unpaired"),
  grep: readGrep,
  generated: readGenerated,
  defaultBranch: (repo: string) => Cache.get(caches.baseName, repo),
  stackParent: (repo: string, branch: string) =>
    Cache.get(caches.baseName, repo).pipe(
      Effect.flatMap((fallback) =>
        Cache.get(caches.parent, `${repo}${SPLIT}${branch}${SPLIT}${fallback}`),
      ),
    ),
  refs: readRefs,
  commits: (repo: string, branch: string, most: number) => readCommits(repo, branch, most),
  resolves: (repo: string, ref: string) => Cache.get(caches.resolved, `${repo}${SPLIT}${ref}`),
  commitOf: commitOnce(caches),
  lastChange: findLastChange,
  fileAt: readFileAt,
  sharedWith: sharedOnce(caches),
  paired: pairedOnce(caches),
})

const makeGit = Effect.fn("Git.make")(function* () {
  return shapeWith(yield* makeCaches())
})

export const GitLive: Layer.Layer<Git> = Layer.effect(Git)(makeGit())
