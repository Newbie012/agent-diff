import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

const commentOn = (branch: string, line: number, body: string) => ({
  branch,
  file: "src/api.ts",
  start: line,
  end: line,
  body,
})

type Handed = { readonly id: string; readonly body: string }

const handedIn = (structured: Record<string, unknown>): ReadonlyArray<Handed> =>
  (structured["comments"] ?? []) as ReadonlyArray<Handed>

describe("when an agent lists the tools adiff mcp offers", () => {
  test("then adiff mcp offers a tool for each command describe marks as the agent's", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const described = (await driver.app.runDescribe()).envelope as {
      commands: ReadonlyArray<{ name: string; agent: boolean; audience: string }>
    }
    const client = driver.app.mcp(branch.worktree)
    await client.open()

    // ACT
    const tools = await client.listTools()

    // ASSERT
    const agents = described.commands.filter((command) => command.agent).map((command) => command.name)
    expect(tools.map((tool) => tool.name).toSorted()).toEqual(
      agents.map((name) => name.replace(" ", "_")).toSorted(),
    )
    expect(agents).toEqual(expect.arrayContaining(["comment take", "comment answer", "comment doing"]))
    expect(agents).not.toContain("comment resolve")
    expect(
      described.commands.filter((command) => command.agent && command.audience === "reviewer").map((command) => command.name),
    ).toEqual([])
  })

  test("then the comment_take tool takes the options of comment take, without the wait", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.open()

    // ACT
    const take = (await client.listTools()).find((tool) => tool.name === "comment_take")

    // ASSERT
    expect(take?.inputSchema.properties["fields"]).toMatchObject({ type: "string" })
    expect(take?.inputSchema.properties["worktree"]).toMatchObject({ type: "string" })
    expect(Object.keys(take?.inputSchema.properties ?? {})).not.toContain("wait")
  })

  test("then the comment_answer tool requires the id and the body, and takes its flag and its choices as a boolean and a list", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.open()

    // ACT
    const answer = (await client.listTools()).find((tool) => tool.name === "comment_answer")

    // ASSERT
    expect(answer?.inputSchema.required).toEqual(["id", "body"])
    expect(answer?.inputSchema.properties["question"]).toMatchObject({ type: "boolean" })
    expect(answer?.inputSchema.properties["choice"]).toMatchObject({ type: "array" })
  })
})

describe("when an agent calls an adiff mcp tool", () => {
  test("then comment_take answers with the envelope comment take prints, as structured content", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    const client = driver.app.mcp(branch.worktree)
    await client.open()

    // ACT
    const taken = await client.call("comment_take")

    // ASSERT
    expect(taken.isError).toBe(false)
    expect(taken.structured).toMatchObject({ ok: true, branch: branch.name })
    expect(handedIn(taken.structured).map((comment) => comment.body)).toEqual(["why three"])
    expect(JSON.parse(taken.text)).toEqual(taken.structured)
  })

  test("then a tool called with no address acts on the worktree adiff mcp was started in", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    const client = driver.app.mcp(branch.worktree, { from: branch.worktree })
    await client.open()

    // ACT
    const taken = await client.call("comment_take")

    // ASSERT
    expect(handedIn(taken.structured).map((comment) => comment.body)).toEqual(["why three"])
  })

  test("then comment_answer files the answer the reviewer reads on the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    const client = driver.app.mcp(branch.worktree)
    await client.open()
    const id = handedIn((await client.call("comment_take")).structured)[0]?.id ?? ""

    // ACT
    const answered = await client.call("comment_answer", {
      id,
      body: "Two or three?",
      choice: ["Two", "Three"],
    })

    // ASSERT
    expect(answered.structured).toMatchObject({ ok: true })
    const listed = (await driver.app.run(["comment", "list", "--worktree", branch.worktree])).envelope as {
      comments: ReadonlyArray<{ answers: ReadonlyArray<unknown> }>
    }
    expect(listed.comments[0]?.answers).toEqual([
      expect.objectContaining({ body: "Two or three?", asks: true, choices: ["Two", "Three"] }),
    ])
  })

  test("then layers_set takes the reading order as an object and layers_show answers with it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.open()
    const tools = await client.listTools()
    const properties = tools.find((tool) => tool.name === "layers_set")?.inputSchema.properties ?? {}
    const named = Object.keys(properties).find((name) => properties[name]?.type === "object") ?? ""

    // ACT
    const set = await client.call("layers_set", {
      [named]: { layers: [{ title: "The new constant", spans: [{ path: "src/api.ts", start: 4, end: 4 }] }] },
    })
    const shown = await client.call("layers_show", { fields: "layers" })

    // ASSERT
    expect(set.structured).toMatchObject({ ok: true })
    expect(JSON.stringify(shown.structured)).toContain("The new constant")
  })

  test("then a refused call answers with the refusal comment answer prints, marked as an error", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.open()

    // ACT
    const refused = await client.call("comment_answer", { id: "nothing", body: "done" })

    // ASSERT
    expect(refused.isError).toBe(true)
    expect(refused.structured).toMatchObject({ ok: false, error: { type: "UnknownComment" } })
  })

  test("then comment_take refuses a wait and names the options the tool takes", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.open()

    // ACT
    const refused = await client.call("comment_take", { wait: 30 })

    // ASSERT
    expect(refused.isError).toBe(true)
    expect(refused.structured).toMatchObject({ ok: false, error: { type: "UnknownOption" } })
  })

  test("then adiff mcp refuses a reviewer's command by name, as a tool it does not offer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.open()

    // ACT
    const refused = await client.request("tools/call", { name: "comment_resolve", arguments: { id: "c1" } })

    // ASSERT
    expect(refused.error?.code).toBe(-32602)
  })
})

describe("when an MCP client opens adiff mcp on the newer protocol revision", () => {
  test("then adiff mcp answers the discovery and serves the same tools", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    const client = driver.app.mcp(branch.worktree)

    // ACT
    const discovered = await client.discover()
    const taken = await client.call("comment_take")

    // ASSERT
    expect(discovered.result?.["supportedVersions"]).toContain("2026-07-28")
    expect(handedIn(taken.structured).map((comment) => comment.body)).toEqual(["why three"])
  })
})
