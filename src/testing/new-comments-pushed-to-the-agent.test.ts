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

type Taken = { readonly comments: ReadonlyArray<Handed>; readonly replaced?: boolean }

const takenOf = (result: { readonly envelope: unknown }): Taken => result.envelope as Taken

const handedIn = (content: string): ReadonlyArray<Handed> =>
  (JSON.parse(content.slice(content.indexOf("\n") + 1)) as Taken).comments

const bodiesIn = (content: string): ReadonlyArray<string> => handedIn(content).map((comment) => comment.body)

const channelOf = (opened: { readonly result?: Record<string, unknown> }): unknown =>
  (opened.result?.["capabilities"] as { experimental?: Record<string, unknown> } | undefined)
    ?.experimental?.["claude/channel"]

const listening = async (driver: TestDriver, worktree: string, after?: string): Promise<string> => {
  await expect
    .poll(async () => (await driver.agent.listeningWait(worktree)) ?? after, { timeout: 10_000 })
    .not.toBe(after)
  return (await driver.agent.listeningWait(worktree)) ?? ""
}

describe("when adiff mcp is started with push", () => {
  test("then adiff mcp declares the channel Claude Code listens on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree, { push: true })

    // ACT
    const opened = await client.open()

    // ASSERT
    expect(channelOf(opened)).toEqual({})
  })

  test("then adiff mcp turns the newer protocol revision down, so the client opens on the earlier one", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree, { push: true })

    // ACT
    const discovered = await client.discover()
    const opened = await client.open()

    // ASSERT
    expect(discovered.error?.code).toBe(-32601)
    expect(channelOf(opened)).toEqual({})
  })

  test("then a comment the reviewer sends reaches the session as one channel event carrying the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree, { push: true })
    await client.open()
    await listening(driver, branch.worktree)

    // ACT
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    const event = await client.eventAfter(0)
    await client.quietFor()

    // ASSERT
    expect(event.meta).toEqual({ count: "1" })
    expect(bodiesIn(event.content)).toEqual(["why three"])
    expect(handedIn(event.content)[0]?.id).not.toBe("")
    expect(client.events()).toHaveLength(1)
  })

  test("then a comment the channel event handed over is not handed over again by a waiting take", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree, { push: true })
    await client.open()
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    await client.eventAfter(0)

    // ACT
    const waited = await driver.app.runTake(branch.worktree, 1)

    // ASSERT
    expect(takenOf(waited).comments).toEqual([])
  })

  test("then a comment the channel event handed over is still collected by comment_take until it is answered", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree, { push: true })
    await client.open()
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    const id = handedIn((await client.eventAfter(0)).content)[0]?.id ?? ""

    // ACT
    const owed = await client.call("comment_take")
    await client.call("comment_answer", { id, body: "the third is the retry" })
    const after = await client.call("comment_take")

    // ASSERT
    expect((owed.structured["comments"] as ReadonlyArray<Handed>).map((comment) => comment.id)).toEqual([id])
    expect(after.structured["comments"]).toEqual([])
  })

  test("then a comment that was waiting before the session opened arrives once the session opens", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    await driver.app.runComment(commentOn(branch.name, 4, "left overnight"))
    const client = driver.app.mcp(branch.worktree, { push: true })

    // ACT
    await client.open()
    const event = await client.eventAfter(0)

    // ASSERT
    expect(bodiesIn(event.content)).toEqual(["left overnight"])
  })

  test("then a reply on a thread the agent answered arrives as a channel event of its own", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    await driver.app.runComment(commentOn(branch.name, 4, "why two of these"))
    const client = driver.app.mcp(branch.worktree, { push: true })
    await client.open()
    const id = handedIn((await client.eventAfter(0)).content)[0]?.id ?? ""
    await client.call("comment_answer", { id, body: "which two did you mean" })

    // ACT
    await driver.app.runReply({ branch: branch.name, to: id, body: "the imports" })
    const event = await client.eventAfter(1)

    // ASSERT
    expect(bodiesIn(event.content)).toEqual(["the imports"])
  })

  test("then a second comment arrives alone, without the comment the agent is still working on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    await driver.app.runComment(commentOn(branch.name, 4, "being worked on"))
    const client = driver.app.mcp(branch.worktree, { push: true })
    await client.open()
    await client.eventAfter(0)

    // ACT
    await driver.app.runComment(commentOn(branch.name, 5, "a second point"))
    const event = await client.eventAfter(1)

    // ASSERT
    expect(bodiesIn(event.content)).toEqual(["a second point"])
  })
})

describe("when a waiting take on the command line and adiff mcp with push share a worktree", () => {
  test("then a waiting take that was listening first keeps listening, and takes the comment adiff mcp leaves alone", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const waiting = driver.app.runTake(branch.worktree, 30)
    await listening(driver, branch.worktree)
    const client = driver.app.mcp(branch.worktree, { push: true })
    await client.open()
    await client.quietFor()

    // ACT
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    const waited = takenOf(await waiting)
    await client.quietFor()

    // ASSERT
    expect(waited.replaced).toBeUndefined()
    expect(waited.comments.map((comment) => comment.body)).toEqual(["why three"])
    expect(client.events()).toEqual([])
  })

  test("then a waiting take started later takes the listening over, and adiff mcp sends no event for the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree, { push: true })
    await client.open()
    const server = await listening(driver, branch.worktree)
    const waiting = driver.app.runTake(branch.worktree, 30)
    await listening(driver, branch.worktree, server)

    // ACT
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    const waited = takenOf(await waiting)
    await client.quietFor()

    // ASSERT
    expect(waited.comments.map((comment) => comment.body)).toEqual(["why three"])
    expect(client.events()).toEqual([])
  })

  test("then adiff mcp hands comments over again once the waiting take that took over has ended", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree, { push: true })
    await client.open()
    const server = await listening(driver, branch.worktree)
    const waiting = driver.app.runTake(branch.worktree, 30)
    const wait = await listening(driver, branch.worktree, server)
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    await waiting

    // ACT
    await listening(driver, branch.worktree, wait)
    await driver.app.runComment(commentOn(branch.name, 5, "and this"))
    const event = await client.eventAfter(0, 15_000)

    // ASSERT
    expect(bodiesIn(event.content)).toEqual(["and this"])
  })
})

describe("when adiff mcp is started without push", () => {
  test("then adiff mcp declares no channel and sends no event for a new comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    const opened = await client.open()

    // ACT
    await driver.app.runComment(commentOn(branch.name, 4, "why three"))
    await client.quietFor()

    // ASSERT
    expect(channelOf(opened)).toBeUndefined()
    expect(client.events()).toEqual([])
    expect(await driver.agent.listeningWait(branch.worktree)).toBeUndefined()
  })
})
