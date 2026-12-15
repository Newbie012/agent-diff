import { createHash } from "node:crypto"
import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync } from "node:fs"
import { connect, createServer } from "node:net"
import { join, resolve } from "node:path"
import { Effect } from "effect"
import { here } from "./upgrade.ts"

export type ConfirmRestart = (ready: boolean) => void

const REQUEST = "R"
const READY = "Y"
const WAIT_MS = 35_000
const OWNER_ONLY = 0o700
const OTHERS = 0o077

export const installedExecutable = (): string => {
  const stable = process.execPath.replace(/\/Cellar\/adiff\/[^/]+\/bin\/adiff$/, "/opt/adiff/bin/adiff")
  return existsSync(stable) ? stable : process.execPath
}

const prefix = (root: string): string => {
  const install = process.versions["bun"] === undefined ? here().module : installedExecutable()
  const key = createHash("sha256").update(JSON.stringify([resolve(root), install])).digest("hex")
  return `${key.slice(0, 24)}-`
}

const privateDirectory = (create: boolean): string | undefined => {
  const uid = process.getuid?.()
  if (uid === undefined) return undefined
  const path = `/tmp/adiff-web-${uid}`
  if (create) mkdirSync(path, { recursive: true, mode: OWNER_ONLY })
  const info = lstatSync(path, { throwIfNoEntry: false })
  return info?.isDirectory() && info.uid === uid && (info.mode & OTHERS) === 0 ? path : undefined
}

const directory = (create: boolean): string | undefined => {
  try {
    return privateDirectory(create)
  } catch {
    return undefined
  }
}

export const onUpgrade = (
  root: string,
  port: number,
  restart: (confirm: ConfirmRestart) => void,
): (() => void) => {
  const folder = directory(true)
  if (folder === undefined) {
    process.stderr.write("Automatic restart is unavailable. Cannot open a private socket directory.\n")
    return () => {}
  }
  const path = join(folder, `${prefix(root)}${port}-${process.pid}.sock`)
  const server = createServer((socket) => {
    socket.on("error", () => socket.destroy())
    socket.setTimeout(WAIT_MS, () => socket.destroy())
    const confirm = (ready: boolean): void => void socket.end(ready ? READY : "")
    socket.once("data", (data: Buffer) => {
      if (data.toString() === REQUEST) restart(confirm)
      else socket.destroy()
    })
  })
  server.on("error", (error) => process.stderr.write(`Cannot restart adiff web on upgrade. ${error.message}\n`))
  server.listen(path)
  return () => server.close()
}

const requestRestart = (path: string, port: number): Effect.Effect<number[]> =>
  Effect.callback<number[]>((resume) => {
    const socket = connect(path)
    let settled = false
    const done = (success: boolean): void => {
      if (settled) return
      settled = true
      socket.destroy()
      resume(Effect.succeed(success ? [] : [port]))
    }
    socket.once("connect", () => socket.write(REQUEST))
    socket.once("data", (data: Buffer) => done(data.toString() === READY))
    socket.once("close", () => done(false))
    socket.once("error", (error: NodeJS.ErrnoException) => {
      const stale = error.code === "ECONNREFUSED"
      if (stale && lstatSync(path, { throwIfNoEntry: false })?.isSocket()) rmSync(path, { force: true })
      done(stale || error.code === "ENOENT")
    })
    socket.setTimeout(WAIT_MS, () => done(false))
    return Effect.sync(() => void socket.destroy())
  })

export const restartPages = Effect.fn("Cli.restartPages")(function* (root: string) {
  const folder = directory(false)
  if (folder === undefined) return []
  const start = prefix(root)
  const names = new RegExp(`^${start}(\\d+)-\\d+\\.sock$`)
  const pages = readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const match = names.exec(entry.name)
    if (!entry.isSocket() || match === null) return []
    return [requestRestart(join(folder, entry.name), Number(match[1]))]
  })
  const failed = yield* Effect.all(pages, { concurrency: "unbounded" })
  return failed.flat()
})
