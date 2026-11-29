import { randomUUID } from "node:crypto"
import { resolve } from "node:path"
import { McpServer, ProtocolError, ProtocolErrorCode, type CallToolResult } from "@modelcontextprotocol/server"
import type { SkillsExtension } from "@modelcontextprotocol/server/ext/skills"
import { serveStdio, StdioServerTransport } from "@modelcontextprotocol/server/stdio"
import { Cause, Effect, type Context } from "effect"
import {
  answering,
  refused,
  settled,
  UnknownOption,
  type Answered,
  type Serving,
} from "../cli/index.ts"
import { pusher, type ChannelEvent, type Handed, type Pusher } from "./push.ts"
import { skillsUnder } from "./skills.ts"
import { callOf, commandFor, tools } from "./tools.ts"

export type McpServing<E, R> = Serving<E, R> & {
  readonly pushed: (worktree: string, listener: string) => Effect.Effect<Handed, E, R>
}

export type Asked = {
  readonly worktree: string | undefined
  readonly push: boolean
  readonly skills: string
  readonly version: string
}

type Session<E, R> = {
  readonly serving: McpServing<E, R>
  readonly context: Context.Context<R>
  readonly home: string
  readonly push: boolean
  readonly version: string
  readonly skills: SkillsExtension | undefined
}

const NAME = "adiff"

const CHANNEL = "claude/channel"

const CHANNEL_EVENT = "notifications/claude/channel"

const WAKES_THE_AGENT: ReadonlySet<string> = new Set(["comments", "state"])

const TOOLS_SAID =
  "adiff is the review of this worktree's diff. Each tool is one adiff command and answers with that command's JSON. With no address, a tool acts on the worktree this server started in. Collect review comments with comment_take, say what you are doing with comment_doing, and answer each by its id with comment_answer."

const PUSH_SAID =
  ' An event tagged <channel source="adiff"> hands you the comments new to this review, as JSON after its first line. They are handed over once, so act on each and answer it by its id. comment_take still collects everything owed an answer. While events arrive, keep no `adiff comment take --wait` running: a wait takes the listening over from this server.'

const resultOf = (answered: Answered): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(answered.answer) }],
  structuredContent: answered.answer,
  isError: answered.exit !== 0,
})

const called = <E, R>(session: Session<E, R>, name: string, input: Readonly<Record<string, unknown>>) => {
  const command = commandFor(name)
  if (command === undefined) {
    throw new ProtocolError(ProtocolErrorCode.InvalidParams, `adiff offers no tool named ${name}`)
  }
  const call = callOf(command, input, session.home)
  const answer =
    call.strange === undefined
      ? answering(session.serving, call.args, call.piped)
      : Effect.succeed(refused(new UnknownOption({ option: call.strange, known: call.known })))
  return Effect.runPromiseWith(session.context)(Effect.map(answer, resultOf))
}

const serverFor = <E, R>(session: Session<E, R>): McpServer => {
  const server = new McpServer(
    { name: NAME, version: session.version },
    {
      instructions: session.push ? `${TOOLS_SAID}${PUSH_SAID}` : TOOLS_SAID,
      capabilities: session.push ? { tools: {}, experimental: { [CHANNEL]: {} } } : { tools: {} },
    },
  )
  server.server.setRequestHandler("tools/list", () => ({ tools: [...tools()] }))
  server.server.setRequestHandler("tools/call", (request) =>
    called(session, request.params.name, request.params.arguments ?? {}),
  )
  session.skills?.attach(server)
  return server
}

const NOTHING_TO_STOP = (): void => undefined

const unwatched = <E, R>(session: Session<E, R>, cause: unknown): (() => void) => {
  const why = JSON.stringify(refused(cause).answer)
  process.stderr.write(`adiff mcp: no review to watch at ${session.home}: ${why}\n`)
  return NOTHING_TO_STOP
}

const watchedBy = (folder: string, pushes: Pusher): (() => void) => {
  const wakes = (what: ReadonlyArray<string>): void => {
    if (what.some((kind) => WAKES_THE_AGENT.has(kind))) pushes.look()
  }
  const watcher = settled(folder, wakes)
  pushes.look()
  return () => {
    watcher.close()
    pushes.stop()
  }
}

const pushing = <E, R>(session: Session<E, R>, server: McpServer) => {
  const listener = randomUUID()
  const tell = (event: ChannelEvent): void => {
    void server.server.notification({ method: CHANNEL_EVENT, params: event })
  }
  const taking = (): Promise<Handed> =>
    Effect.runPromiseWith(session.context)(session.serving.pushed(session.home, listener))
  return session.serving.folderOf(["--worktree", session.home]).pipe(
    Effect.map((folder) => watchedBy(folder, pusher(taking, tell))),
    Effect.catchCause((cause) => Effect.sync(() => unwatched(session, Cause.squash(cause)))),
  )
}

const openWithPush = <E, R>(session: Session<E, R>, done: () => void): void => {
  const server = serverFor(session)
  const watch = { stop: NOTHING_TO_STOP }
  const watching = (stop: () => void): void => {
    watch.stop = stop
  }
  const opened = (): void => {
    void Effect.runPromiseWith(session.context)(pushing(session, server)).then(watching)
  }
  const closed = (): void => {
    watch.stop()
    done()
  }
  Object.assign(server.server, { oninitialized: opened, onclose: closed })
  void server.connect(new StdioServerTransport())
}

const open = <E, R>(session: Session<E, R>, done: () => void): void => {
  if (session.push) return openWithPush(session, done)
  const serving = serveStdio(() => serverFor(session))
  const ended = (): void => {
    void serving.close().then(done)
  }
  process.stdin.once("end", ended)
  return undefined
}

const untilClosed = <E, R>(session: Session<E, R>) =>
  Effect.callback<void>((resume) => open(session, () => resume(Effect.void)))

export const mcp = Effect.fn("Mcp.serve")(function* <E, R>(serving: McpServing<E, R>, asked: Asked) {
  const context = yield* Effect.context<R>()
  const skills = yield* Effect.promise(() => skillsUnder(asked.skills))
  const session: Session<E, R> = {
    serving,
    context,
    home: resolve(asked.worktree ?? process.cwd()),
    push: asked.push,
    version: asked.version,
    skills,
  }
  yield* untilClosed(session)
})
