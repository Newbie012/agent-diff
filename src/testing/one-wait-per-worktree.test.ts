import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

type Answered = {
  readonly comments: ReadonlyArray<{ readonly body: string }>
  readonly replaced?: boolean
  readonly hint?: string
}

const answerOf = (result: { readonly envelope: unknown }): Answered => result.envelope as Answered

const bodiesOf = (result: { readonly envelope: unknown }): ReadonlyArray<string> =>
  answerOf(result).comments.map((comment) => comment.body)

const commentOn = (line: number, body: string) => ({
  file: "src/api.ts",
  start: line,
  end: line,
  body,
})

const listening = async (driver: TestDriver, worktree: string, after?: string): Promise<string> => {
  await expect
    .poll(async () => (await driver.agent.listeningWait(worktree)) ?? after, { timeout: 10_000 })
    .not.toBe(after)
  return (await driver.agent.listeningWait(worktree)) ?? ""
}

describe("when a second waiting take starts on a worktree where a waiting take is already listening", () => {
  test("then the older waiting take ends with no comments and an answer that says it was replaced", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const older = driver.app.runTake(branch.worktree, 30)
    const first = await listening(driver, branch.worktree)

    // ACT
    const newer = driver.app.runTake(branch.worktree, 30)
    await listening(driver, branch.worktree, first)
    const ended = await older

    // ASSERT
    expect(ended.code).toBe(0)
    expect(bodiesOf(ended)).toEqual([])
    expect(answerOf(ended).replaced).toBe(true)
    expect(answerOf(ended).hint).toContain("newer wait")
    await driver.app.runComment({ branch: branch.name, ...commentOn(4, "ends the newer wait") })
    await newer
  })

  test("then a comment written afterwards is handed to the newer waiting take and not to the older one", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const older = driver.app.runTake(branch.worktree, 30)
    const first = await listening(driver, branch.worktree)
    const newer = driver.app.runTake(branch.worktree, 30)
    await listening(driver, branch.worktree, first)

    // ACT
    await driver.app.runComment({ branch: branch.name, ...commentOn(4, "a point for one agent") })
    const [ended, handed] = await Promise.all([older, newer])

    // ASSERT
    expect(bodiesOf(ended)).toEqual([])
    expect(bodiesOf(handed)).toEqual(["a point for one agent"])
    expect(answerOf(handed).replaced).toBeUndefined()
  })
})

describe("when a waiting take runs out with no comment to hand over", () => {
  test("then the answer of the waiting take carries no replaced field", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()

    // ACT
    const waited = await driver.app.runTake(branch.worktree, 1)

    // ASSERT
    expect(waited.code).toBe(0)
    expect(bodiesOf(waited)).toEqual([])
    expect(answerOf(waited).replaced).toBeUndefined()
  })
})

describe("when a take without a wait runs while a waiting take is listening", () => {
  test("then the waiting take keeps listening and is handed the next new comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    await driver.app.runComment({ branch: branch.name, ...commentOn(4, "being worked on") })
    await driver.app.runTake(branch.worktree)
    const waiting = driver.app.runTake(branch.worktree, 30)
    await listening(driver, branch.worktree)

    // ACT
    const plain = await driver.app.runTake(branch.worktree)
    await driver.app.runComment({ branch: branch.name, ...commentOn(5, "a second point") })
    const waited = await waiting

    // ASSERT
    expect(bodiesOf(plain)).toEqual(["being worked on"])
    expect(answerOf(plain).replaced).toBeUndefined()
    expect(bodiesOf(waited)).toEqual(["a second point"])
    expect(answerOf(waited).replaced).toBeUndefined()
  })
})
