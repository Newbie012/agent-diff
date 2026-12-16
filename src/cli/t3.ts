import { execFile } from "node:child_process"
import { randomUUID } from "node:crypto"
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { isDeepStrictEqual, promisify } from "node:util"
import { Effect } from "effect"
import { T3Unavailable } from "./error.ts"
import { worktreeAbove } from "./standing.ts"

const REVIEW = { name: "adiff", command: "adiff t3 review --listen", stopOnSettle: true }
const RETRY = { name: "Retry adiff", command: "adiff t3 send" }
const ACTIONS = [REVIEW, RETRY]

const upgradeAction = (script: Record<string, unknown>) => {
  const old = { ...REVIEW, name: "Review with adiff" }
  if (isDeepStrictEqual(script, old)) return REVIEW
  if (isDeepStrictEqual(script, { ...old, command: "adiff t3 review" })) return REVIEW
  if (isDeepStrictEqual(script, { ...RETRY, name: "Send review to agent" })) return RETRY
  return script
}

const MAX_ACTIONS = 50
const CLI_MS = 15_000
const exec = promisify(execFile)

const unavailable = (cause: unknown): T3Unavailable =>
  new T3Unavailable({ reason: cause instanceof Error ? cause.message : String(cause) })

export const t3Root = Effect.fn("Cli.t3Root")(function* () {
  const root = worktreeAbove(process.cwd())
  if (root === undefined) return yield* unavailable("Run this command inside a git worktree.")
  return root
})

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const actionsIn = (value: unknown): ReadonlyArray<Record<string, unknown>> => {
  if (value === undefined) return []
  if (!Array.isArray(value) || !value.every(record)) throw new Error("Expected an array of actions in t3.json.")
  return value
}

const mergeActions = (project: Record<string, unknown>) => {
  const previous = actionsIn(project["scripts"])
  const scripts = previous.map(upgradeAction)
  const additions = ACTIONS.filter((action) => {
    const named = scripts.filter((script) => script["name"] === action.name)
    if (named.length === 0) return true
    if (named.length === 1 && isDeepStrictEqual(named[0], action)) return false
    throw new Error(`An action called "${action.name}" already exists in t3.json.`)
  })
  if (scripts.length + additions.length > MAX_ACTIONS) throw new Error("T3 Code allows up to 50 actions.")
  if (additions.length === 0 && isDeepStrictEqual(previous, scripts)) return undefined
  return { ...project, scripts: [...scripts, ...additions] }
}

const install = (root: string) => {
  const file = join(root, "t3.json")
  const info = lstatSync(file, { throwIfNoEntry: false })
  if (info !== undefined && !info.isFile()) throw new Error("Expected a regular file at t3.json.")
  const project: unknown = info === undefined
    ? { $schema: "https://t3.codes/schema/t3.json" }
    : JSON.parse(readFileSync(file, "utf8"))
  if (!record(project)) throw new Error("Expected a JSON object in t3.json.")
  const next = mergeActions(project)
  if (next === undefined) return { file, changed: false }
  const temp = `${file}.${randomUUID()}`
  try {
    writeFileSync(temp, `${JSON.stringify(next, undefined, 2)}\n`, { flag: "wx", mode: info?.mode })
    renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
  return { file, changed: true }
}

export const installT3 = (root: string) =>
  Effect.try({ try: () => install(root), catch: unavailable })

const cli = (): string => {
  const shim = join(homedir(), ".t3", "bin", "t3")
  return process.env["T3CODE_CLI_PATH"] || (existsSync(shim) ? shim : "t3")
}

const sameRoot = (folder: unknown, root: string) =>
  typeof folder === "string" && realpathSync(folder) === root

const threadIn = (body: string, id: string) => {
  const response: unknown = JSON.parse(body)
  const thread = record(response) ? response["thread"] : undefined
  if (!record(thread) || thread["threadId"] !== id) throw new Error("T3 Code could not identify this thread.")
  if (thread["settled"] || thread["archived"]) throw new Error("This T3 Code thread is no longer active.")
  return thread
}

const checkedThread = (body: string, id: string, root: string, branch: string): boolean => {
  const thread = threadIn(body, id)
  const folder = thread["worktreePath"] ?? process.env["T3CODE_PROJECT_ROOT"]
  if (!sameRoot(folder, root)) throw new Error("This thread belongs to a different worktree.")
  if (thread["branch"] !== branch) throw new Error("This thread belongs to a different branch.")
  return thread["pendingRequestCount"] === 0
}

const MESSAGE = [
  "Run `adiff comment take` in this worktree. Address each outstanding review comment,",
  "follow any instructions for reviewing someone else's pull request, and reply under each id",
  "with `adiff comment answer --id <id> --body '…'`. Leave settlement to the reviewer.",
].join(" ")

const runT3 = (args: string[]) =>
  Effect.tryPromise({
    try: (signal) => exec(cli(), ["thread", ...args], { timeout: CLI_MS, signal }),
    catch: unavailable,
  })

export const t3Session = Effect.fn("Cli.t3Session")(function* (root: string, branch: string) {
  const id = process.env["T3CODE_THREAD_ID"]?.trim()
  if (!id) return yield* unavailable("Run the review action from a T3 Code thread.")
  const ready = Effect.fn("Cli.ready")(function* () {
    const { stdout } = yield* runT3(["show", id, "--messages", "0", "--json"])
    return yield* Effect.try({ try: () => checkedThread(stdout, id, root, branch), catch: unavailable })
  })
  const send = Effect.asVoid(runT3(["send", id, MESSAGE]))
  return { id, ready: ready(), send }
})

export const notifyT3 = Effect.fn("Cli.notifyT3")(function* (root: string, branch: string) {
  const session = yield* t3Session(root, branch)
  if (!(yield* session.ready)) return yield* unavailable("Answer the pending T3 Code request before sending a review.")
  return yield* session.send
})
