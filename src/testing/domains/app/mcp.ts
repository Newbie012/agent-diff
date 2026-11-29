import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process"
import { createInterface } from "node:readline"

export type McpMessage = {
  readonly id?: number | string
  readonly method?: string
  readonly params?: Record<string, unknown>
  readonly result?: Record<string, unknown>
  readonly error?: { readonly code: number; readonly message: string }
}

export type ToolAnswer = {
  readonly isError: boolean
  readonly structured: Record<string, unknown>
  readonly text: string
}

export type ListedTool = {
  readonly name: string
  readonly description: string
  readonly inputSchema: {
    readonly properties: Record<string, { readonly type: string }>
    readonly required?: ReadonlyArray<string>
  }
}

export type ChannelEvent = {
  readonly content: string
  readonly meta: Record<string, string>
}

type Waiter = {
  readonly wanted: (message: McpMessage) => boolean
  readonly done: (message: McpMessage) => void
}

const CHANNEL = "notifications/claude/channel"

const EARLIER_REVISION = "2025-11-25"

const NEWER_REVISION = "2026-07-28"

const NEWER_META = {
  "io.modelcontextprotocol/protocolVersion": NEWER_REVISION,
  "io.modelcontextprotocol/clientCapabilities": {},
}

export class McpAdiff {
  private readonly child: ChildProcessWithoutNullStreams
  private readonly heard: Array<McpMessage> = []
  private readonly waiters: Array<Waiter> = []
  private next = 0
  private meta: Record<string, unknown> | undefined

  constructor(child: ChildProcessWithoutNullStreams) {
    this.child = child
    createInterface({ input: child.stdout }).on("line", (line) => this.hear(line))
  }

  static start(command: string, args: ReadonlyArray<string>, env: NodeJS.ProcessEnv, cwd: string): McpAdiff {
    return new McpAdiff(spawn(command, [...args], { env, cwd, stdio: ["pipe", "pipe", "pipe"] }))
  }

  private hear(line: string): void {
    const parsed = JSON.parse(line) as McpMessage
    this.heard.push(parsed)
    for (const waiter of Array.from(this.waiters)) {
      if (!waiter.wanted(parsed)) continue
      this.waiters.splice(this.waiters.indexOf(waiter), 1)
      waiter.done(parsed)
    }
  }

  private send(message: Record<string, unknown>): void {
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`)
  }

  private until(wanted: (message: McpMessage) => boolean, timeoutMs: number): Promise<McpMessage> {
    const already = this.heard.find(wanted)
    if (already !== undefined) return Promise.resolve(already)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("adiff mcp said nothing in time")), timeoutMs)
      this.waiters.push({
        wanted,
        done: (message) => {
          clearTimeout(timer)
          resolve(message)
        },
      })
    })
  }

  request(method: string, params: Record<string, unknown> = {}): Promise<McpMessage> {
    this.next += 1
    const id = this.next
    const carried = this.meta === undefined ? params : { ...params, _meta: this.meta }
    this.send({ id, method, params: carried })
    return this.until((message) => message.id === id && message.method === undefined, 10_000)
  }

  async open(): Promise<McpMessage> {
    const opened = await this.request("initialize", {
      protocolVersion: EARLIER_REVISION,
      capabilities: {},
      clientInfo: { name: "a test", version: "1" },
    })
    this.send({ method: "notifications/initialized" })
    return opened
  }

  async discover(): Promise<McpMessage> {
    this.meta = NEWER_META
    const discovered = await this.request("server/discover")
    if (discovered.error !== undefined) this.meta = undefined
    return discovered
  }

  async listTools(): Promise<ReadonlyArray<ListedTool>> {
    const listed = await this.request("tools/list")
    return (listed.result?.["tools"] ?? []) as ReadonlyArray<ListedTool>
  }

  async call(name: string, given: Record<string, unknown> = {}): Promise<ToolAnswer> {
    const called = await this.request("tools/call", { name, arguments: given })
    const result = called.result ?? {}
    const content = (result["content"] ?? []) as ReadonlyArray<{ readonly text?: string }>
    return {
      isError: result["isError"] === true,
      structured: (result["structuredContent"] ?? {}) as Record<string, unknown>,
      text: content[0]?.text ?? "",
    }
  }

  events(): ReadonlyArray<ChannelEvent> {
    return this.heard
      .filter((message) => message.method === CHANNEL)
      .map((message) => message.params as unknown as ChannelEvent)
  }

  async eventAfter(count: number, timeoutMs = 8000): Promise<ChannelEvent> {
    let seen = 0
    const wanted = (message: McpMessage): boolean => {
      if (message.method !== CHANNEL) return false
      seen += 1
      return seen > count
    }
    return (await this.until(wanted, timeoutMs)).params as unknown as ChannelEvent
  }

  async quietFor(quietMs = 1200): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, quietMs))
  }

  close(): void {
    this.child.stdin.end()
    this.child.kill()
  }
}
