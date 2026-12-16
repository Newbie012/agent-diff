import { spawn, type ChildProcess } from "node:child_process"
import { existsSync, realpathSync } from "node:fs"
import { connect } from "node:net"
import { dirname, join } from "node:path"
import { Effect, Option } from "effect"
import { pageDir, pagePort } from "./config.ts"
import { BadOption, PageNotShipped, PageStopped } from "./error.ts"
import { installedExecutable, onUpgrade, type ConfirmRestart } from "./page-restart.ts"
import { here } from "./upgrade.ts"

export type StartedPage = {
  readonly url: string
  readonly port: number
  readonly child: ChildProcess
  readonly interrupted: () => boolean
  readonly root: string
}

const DEFAULT_PORT = 4317
const HIGHEST_PORT = 65_535
const LOCAL = "127.0.0.1"
const EVERY_ADDRESS: ReadonlySet<string> = new Set(["0.0.0.0", "::"])
const KNOCK_MS = 100
const START_MS = 30_000
const SAID_MOST = 4_000
const KILL_MS = 3_000
const WHOLE = /^\d+$/

const portOf = (named: Option.Option<string>): Effect.Effect<number, BadOption> => {
  const given = Option.getOrElse(named, () => String(DEFAULT_PORT))
  const port = Number(given)
  return WHOLE.test(given) && port >= 1 && port <= HIGHEST_PORT
    ? Effect.succeed(port)
    : Effect.fail(
        new BadOption({ option: "PORT", given, allowed: ["a whole number from 1 to 65535"] }),
      )
}

const entryIn = (folder: string): string => join(folder, "server", "index.mjs")

const foldersBeside = (installed: {
  readonly executable: string
  readonly module: string
}): ReadonlyArray<string> => [
  join(installed.module, "web"),
  join(installed.module, "..", "..", "web", ".output"),
  join(dirname(realpathSync(installed.executable)), "..", "libexec", "web"),
]

const entryOf = (named: Option.Option<string>): Effect.Effect<string, PageNotShipped> => {
  const looked = Option.match(named, {
    onNone: () => foldersBeside({ ...here(), executable: installedExecutable() }),
    onSome: (folder) => [folder],
  })
  const found = looked.map(entryIn).find((entry) => existsSync(entry))
  return found === undefined ? Effect.fail(new PageNotShipped({ looked })) : Effect.succeed(found)
}

const spaced = (word: string): boolean => /\s/.test(word)

const compiled = (): boolean => process.versions["bun"] !== undefined

const thisAdiff = (): string | undefined => {
  const words = compiled()
    ? [installedExecutable()]
    : [process.execPath, ...process.execArgv, process.argv[1] ?? ""]
  return words.some(spaced) ? undefined : words.join(" ")
}

const withDefault = (name: string, value: string | undefined): Record<string, string> =>
  process.env[name] !== undefined || value === undefined ? {} : { [name]: value }

const envFor = (port: number, storeRoot: string): NodeJS.ProcessEnv => ({
  ...process.env,
  ...withDefault("HOST", LOCAL),
  ...withDefault("ADIFF_BIN", thisAdiff()),
  ...withDefault("ADIFF_WEB_RUNS", join(storeRoot, "web", "runs")),
  PORT: String(port),
  NITRO_PORT: String(port),
})

const knockedAt = (): string => {
  const host = process.env["HOST"] ?? LOCAL
  return EVERY_ADDRESS.has(host) ? LOCAL : host
}

const lastLineOf = (said: string): string =>
  said
    .split("\n")
    .map((line) => line.trim())
    .findLast((line) => line.length > 0) ?? ""

const listening = (child: ChildProcess, port: number): Effect.Effect<void, PageStopped> =>
  Effect.callback<void, PageStopped>((resume) => {
    let said = ""
    let settled = false
    const stopped = (reason: string): PageStopped => new PageStopped({ port, said: reason })
    const settle = (result: Effect.Effect<void, PageStopped>): void => {
      if (settled) return
      settled = true
      clearInterval(knocking)
      clearTimeout(waiting)
      resume(result)
    }
    const knock = (): void => {
      const socket = connect(port, knockedAt())
      socket.on("connect", () => {
        socket.destroy()
        settle(Effect.void)
      })
      socket.on("error", () => socket.destroy())
    }
    const knocking = setInterval(knock, KNOCK_MS)
    const waiting = setTimeout(() => {
      child.kill()
      settle(Effect.fail(stopped("The page did not listen within 30 seconds.")))
    }, START_MS)
    child.stderr?.on("data", (chunk: Buffer) => {
      if (settled) process.stderr.write(chunk)
      else said = `${said}${chunk.toString("utf8")}`.slice(-SAID_MOST)
    })
    child.on("error", (cause) => settle(Effect.fail(stopped(String(cause)))))
    child.on("exit", () => settle(Effect.fail(stopped(lastLineOf(said)))))
    return Effect.sync(() => {
      clearInterval(knocking)
      clearTimeout(waiting)
    })
  })

const free = (port: number): Effect.Effect<void, PageStopped> =>
  Effect.callback<void, PageStopped>((resume) => {
    const socket = connect(port, knockedAt())
    socket.on("connect", () => {
      socket.destroy()
      resume(Effect.fail(new PageStopped({ port, said: `Port ${port} is already in use.` })))
    })
    socket.on("error", () => {
      socket.destroy()
      resume(Effect.void)
    })
    return Effect.sync(() => void socket.destroy())
  })

const stop = (child: ChildProcess): void => {
  child.kill("SIGTERM")
  const timer = setTimeout(() => child.kill("SIGKILL"), KILL_MS)
  timer.unref()
  child.once("exit", () => clearTimeout(timer))
}

const interruptible = (child: ChildProcess): (() => boolean) => {
  let interrupted = false
  const interrupt = (): void => {
    interrupted = true
    stop(child)
  }
  process.once("SIGINT", interrupt)
  process.once("SIGTERM", interrupt)
  child.once("close", () => {
    process.off("SIGINT", interrupt)
    process.off("SIGTERM", interrupt)
  })
  return () => interrupted
}

const waitForExit = (page: StartedPage): Effect.Effect<number | ConfirmRestart> =>
  Effect.callback<number | ConfirmRestart>((resume) => {
    let request: ConfirmRestart | undefined
    const close = onUpgrade(page.root, page.port, (confirm) => {
      if (page.interrupted() || request !== undefined) return confirm(false)
      request = confirm
      stop(page.child)
    })
    const ended = (code: number | null): void => {
      close()
      if (page.interrupted()) request?.(false)
      resume(Effect.succeed(page.interrupted() ? 0 : (request ?? code ?? 1)))
    }
    if (page.child.exitCode !== null || page.child.signalCode !== null) ended(page.child.exitCode)
    else page.child.once("exit", ended)
    return Effect.sync(() => void page.child.kill())
  })

export const startPage = Effect.fn("Cli.startPage")(function* (storeRoot: string) {
  const port = yield* portOf(yield* Effect.orDie(pagePort))
  const entry = yield* entryOf(yield* Effect.orDie(pageDir))
  yield* free(port)
  const child = spawn(compiled() ? "node" : process.execPath, [entry], {
    env: envFor(port, storeRoot),
    stdio: ["ignore", "ignore", "pipe"],
  })
  const interrupted = interruptible(child)
  yield* listening(child, port)
  return { url: `http://localhost:${port}`, port, child, interrupted, root: storeRoot } satisfies StartedPage
})

export const pageEnded = Effect.fn("Cli.pageEnded")(function* (page: StartedPage) {
  let result = yield* waitForExit(page)
  while (typeof result !== "number") {
    const confirm = result
    const ready = Effect.sync(() => confirm(true))
    const failed = Effect.sync(() => confirm(false))
    const next = yield* startPage(page.root).pipe(
      Effect.tap(() => ready),
      Effect.onError(() => failed),
    )
    result = yield* waitForExit(next)
  }
  return result
})

const PAGE_CHECK_MS = 2_000

const isPage = (response: Response) =>
  Effect.tryPromise(() => response.text()).pipe(
    Effect.map((html) => response.ok && html.includes("<title>adiff</title>")),
  )

export const currentPage = Effect.fn("Cli.currentPage")(function* () {
  const configured = process.env["ADIFF_WEB_URL"]?.trim()
  if (configured) {
    if (!/^https?:\/\//i.test(configured) || !URL.canParse(configured)) {
      return yield* new BadOption({ option: "ADIFF_WEB_URL", given: configured, allowed: ["an HTTP or HTTPS URL"] })
    }
    return configured.replace(/\/+$/, "")
  }
  const port = yield* portOf(yield* Effect.orDie(pagePort))
  const url = `http://localhost:${port}`
  const running = yield* Effect.tryPromise(() =>
    fetch(url, { redirect: "error", signal: AbortSignal.timeout(PAGE_CHECK_MS) }),
  ).pipe(
    Effect.flatMap(isPage),
    Effect.orElseSucceed(() => false),
  )
  return running ? url : undefined
})
