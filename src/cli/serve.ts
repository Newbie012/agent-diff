import { mkdirSync, watch, type FSWatcher } from "node:fs"
import { createInterface } from "node:readline"
import { Context, Effect, Layer, Cause } from "effect"
import { BadRequest, NotServed } from "./error.ts"
import { failure } from "./report.ts"
import { Piped } from "./parse.ts"

export class Replies extends Context.Service<
  Replies,
  { readonly say: (line: string) => Effect.Effect<void> }
>()("adiff/Replies") {}

export const toStdout: Layer.Layer<Replies> = Layer.succeed(Replies)({
  say: (line) => Effect.sync(() => void process.stdout.write(`${line}\n`)),
})

const NOT_SERVED: ReadonlySet<string> = new Set([
  "review open", "review pane", "resume", "upgrade", "serve", "mcp", "web",
  "install t3", "t3 review", "t3 send",
])

const SETTLE_MS = 120

export type Answered = { readonly exit: number; readonly answer: unknown }

type Request = {
  readonly id: unknown
  readonly args?: ReadonlyArray<string>
  readonly piped?: string
  readonly watch?: ReadonlyArray<string>
  readonly unwatch?: boolean
}

export type Serving<E, R> = {
  readonly nameOf: (args: ReadonlyArray<string>) => string
  readonly run: (name: string, args: ReadonlyArray<string>) => Effect.Effect<void, E, R | Replies | Piped>
  readonly folderOf: (args: ReadonlyArray<string>) => Effect.Effect<string, E, R>
}

export const refused = (cause: unknown): Answered => {
  const reported = failure(cause)
  return { exit: reported.exit, answer: JSON.parse(reported.line) as unknown }
}

const write = (line: unknown): void => {
  process.stdout.write(`${JSON.stringify(line)}\n`)
}

export const answering = <E, R>(serving: Serving<E, R>, args: ReadonlyArray<string>, piped = "") => {
  const name = serving.nameOf(args)
  if (NOT_SERVED.has(name)) return Effect.succeed(refused(new NotServed({ command: name })))
  const heard: Array<string> = []
  return serving.run(name, args).pipe(
    Effect.provideService(Replies, { say: (line) => Effect.sync(() => void heard.push(line)) }),
    Effect.provideService(Piped, { text: Effect.succeed(piped) }),
    Effect.map((): Answered => ({ exit: 0, answer: JSON.parse(heard.at(-1) ?? "{}") as unknown })),
    Effect.catchCause((cause) => Effect.succeed(refused(Cause.squash(cause)))),
  )
}

const KIND_OF: Readonly<Record<string, string>> = {
  "inbox.jsonl": "comments",
  "outbox.jsonl": "comments",
  "state.json": "state",
  "layers.json": "layers",
  "watch.json": "watch",
  "theme.json": "theme",
  "wait.json": "watch",
}

const heldOpen = (name: string | null): boolean => name !== null && name.endsWith(".lock")

const kindOf = (name: string | null): string => {
  if (name === null) return "other"
  const file = Object.keys(KIND_OF).find((known) => name === known || name.startsWith(`${known}.`))
  return file === undefined ? "other" : (KIND_OF[file] ?? "other")
}

export const settled = (folder: string, tell: (what: ReadonlyArray<string>) => void): FSWatcher => {
  mkdirSync(folder, { recursive: true })
  let timer: NodeJS.Timeout | undefined
  const seen = new Set<string>()
  const told = (): void => {
    const what = [...seen].toSorted()
    seen.clear()
    tell(what)
  }
  const watcher = watch(folder, (_event, name) => {
    if (heldOpen(name)) return
    seen.add(kindOf(name))
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(told, SETTLE_MS)
  })
  watcher.on("error", () => undefined)
  return watcher
}

const notify = (request: Request) => (what: ReadonlyArray<string>): void => {
  if (request.watch?.[0] !== "theme") return write({ id: request.id, event: "changed", what })
  if (what.includes("theme")) write({ id: request.id, event: "changed", what: ["theme"] })
}

const watching = <E, R>(
  serving: Serving<E, R>,
  request: Request,
  watchers: Map<unknown, FSWatcher>,
) =>
  serving.folderOf(request.watch ?? []).pipe(
    Effect.map((folder): Answered => {
      watchers.get(request.id)?.close()
      watchers.set(request.id, settled(folder, notify(request)))
      return { exit: 0, answer: { ok: true, watching: folder } }
    }),
    Effect.catchCause((cause) => Effect.succeed(refused(Cause.squash(cause)))),
  )

const unwatching = (request: Request, watchers: Map<unknown, FSWatcher>): Answered => {
  watchers.get(request.id)?.close()
  watchers.delete(request.id)
  return { exit: 0, answer: { ok: true, watching: false } }
}

const readRequest = (line: string): Request | undefined => {
  try {
    const parsed: unknown = JSON.parse(line)
    if (typeof parsed !== "object" || parsed === null || !("id" in parsed)) return undefined
    return parsed
  } catch {
    return undefined
  }
}

const handled = <E, R>(
  serving: Serving<E, R>,
  line: string,
  watchers: Map<unknown, FSWatcher>,
): Effect.Effect<void, never, R> => {
  const request = readRequest(line)
  if (request === undefined) {
    return Effect.sync(() => write(refused(new BadRequest({ line }))))
  }
  const answer =
    request.unwatch === true
      ? Effect.succeed(unwatching(request, watchers))
      : request.watch !== undefined
        ? watching(serving, request, watchers)
        : answering(serving, request.args ?? [], typeof request.piped === "string" ? request.piped : "")
  return Effect.map(answer, (said) => write({ id: request.id, ...said }))
}

type Listening<R> = {
  readonly context: Context.Context<R>
  readonly watchers: Map<unknown, FSWatcher>
  readonly done: () => void
}

const listen = <E, R>(serving: Serving<E, R>, listening: Listening<R>): void => {
  const lines = createInterface({ input: process.stdin })
  const heard = (line: string): void => {
    if (line.trim().length === 0) return
    Effect.runForkWith(listening.context)(handled(serving, line, listening.watchers))
  }
  const closed = (): void => {
    for (const watcher of listening.watchers.values()) watcher.close()
    listening.done()
  }
  lines.on("line", heard)
  lines.on("close", closed)
}

export const serve = Effect.fn("Cli.serve")(function* <E, R>(serving: Serving<E, R>) {
  const context = yield* Effect.context<R>()
  const watchers = new Map<unknown, FSWatcher>()
  yield* Effect.callback<void>((resume) => {
    listen(serving, { context, watchers, done: () => resume(Effect.void) })
  })
})
