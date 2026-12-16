import { spawn, type ChildProcess } from "node:child_process"
import { mkdir, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { join } from "node:path"

export type PageEnded = { readonly code: number; readonly stdout: string; readonly stderr: string }

export type StandIn = { readonly stops?: string; readonly build?: string }

const answering = (build?: string): string => [
  'import { createServer } from "node:http"',
  `const said = JSON.stringify({ build: ${JSON.stringify(build)}, adiff: process.env.ADIFF_BIN, runs: process.env.ADIFF_WEB_RUNS })`,
  "const server = createServer((_, response) => response.end(said))",
  'server.listen(Number(process.env.PORT), process.env.HOST ?? "127.0.0.1")',
  'process.on("SIGTERM", () => process.exit(0))',
].join("\n")

const stopping = (said: string): string =>
  [`process.stderr.write(${JSON.stringify(`${said}\n`)})`, "process.exit(1)"].join("\n")

export const writeStandIn = async (folder: string, page: StandIn): Promise<string> => {
  await mkdir(join(folder, "server"), { recursive: true })
  const script = page.stops === undefined ? answering(page.build) : stopping(page.stops)
  await writeFile(join(folder, "server", "index.mjs"), `${script}\n`)
  return folder
}

export const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer()
    server.on("error", reject)
    server.listen(0, "127.0.0.1", () => {
      const address = server.address()
      const port = typeof address === "object" && address !== null ? address.port : 0
      server.close(() => resolve(port))
    })
  })

export class StartedPage {
  private readonly child: ChildProcess
  private stdout = ""
  private stderr = ""
  private readonly ending: Promise<PageEnded>

  constructor(child: ChildProcess) {
    this.child = child
    child.stdout?.on("data", (chunk: Buffer) => {
      this.stdout += chunk.toString("utf8")
    })
    child.stderr?.on("data", (chunk: Buffer) => {
      this.stderr += chunk.toString("utf8")
    })
    this.ending = new Promise((resolve) => {
      child.on("close", (code) => resolve({ code: code ?? 1, stdout: this.stdout, stderr: this.stderr }))
    })
  }

  static start(command: string, args: ReadonlyArray<string>, env: NodeJS.ProcessEnv, cwd?: string): StartedPage {
    return new StartedPage(spawn(command, [...args], { env, cwd, stdio: ["ignore", "pipe", "pipe"] }))
  }

  printed(timeoutMs = 15_000): Promise<string> {
    return new Promise((resolve, reject) => {
      const refuse = (): void => reject(new Error(`adiff web printed nothing: ${this.stderr}`))
      const timer = setTimeout(refuse, timeoutMs)
      const read = (): void => {
        if (!this.stdout.includes("\n")) return
        clearTimeout(timer)
        resolve(this.stdout.split("\n")[0] ?? "")
      }
      this.child.stdout?.on("data", read)
      this.child.on("close", () => {
        clearTimeout(timer)
        refuse()
      })
      read()
    })
  }

  ended(): Promise<PageEnded> {
    return this.ending
  }

  async close(): Promise<void> {
    if (this.child.exitCode === null) this.child.kill("SIGTERM")
    await this.ending
  }
}
