import { join } from "node:path"
import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { commented, listedOf, refusalOf } from "./fixture.ts"

describe("when an agent runs a command inside a worktree and names no review", () => {
  test("then comment list answers with the comments of that worktree", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list"], {}, branch.worktree)

    // ASSERT
    expect(result.code).toBe(0)
    expect(listedOf(result.envelope).map((one) => one.body)).toEqual(["why is this here"])
  })

  test("then comment list run from a folder inside the worktree answers with the same comments", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list"], {}, join(branch.worktree, "src"))

    // ASSERT
    expect(result.code).toBe(0)
    expect(listedOf(result.envelope).map((one) => one.body)).toEqual(["why is this here"])
  })

  test("then --branch alone names a branch of the repository the command runs in", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list", "--branch", branch.name], {}, driver.app.repoPath())

    // ASSERT
    expect(result.code).toBe(0)
    expect(listedOf(result.envelope).map((one) => one.body)).toEqual(["why is this here"])
  })
})

describe("when an agent gives a comment id without --id", () => {
  test("then comment doing with a bare id and no --body puts Working on it on the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    const said = await driver.app.run(["comment", "doing", id], {}, branch.worktree)

    // ASSERT
    const [listed] = listedOf((await driver.app.runThreads(branch.name)).envelope)
    expect(said.code).toBe(0)
    expect(listed?.doing?.body).toBe("Working on it")
  })

  test("then comment answer files the answer under the bare id", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    await driver.app.run(["comment", "answer", id, "--worktree", branch.worktree, "--body", "dropped it"])

    // ASSERT
    const [listed] = listedOf((await driver.app.runThreads(branch.name)).envelope)
    expect(listed?.answers.map((one) => one.body)).toEqual(["dropped it"])
  })

  test("then a bare id beside --id is refused as an id given twice", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "doing", id, "--worktree", branch.worktree, "--id", id])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope).type).toBe("IdGivenTwice")
  })

  test("then two bare ids are refused, and the suggestion says to run comment doing once for each id", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "doing", id, "another-id", "--worktree", branch.worktree])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope).type).toBe("SeveralIds")
    expect(refusalOf(result.envelope).suggestion).toContain("once for each id")
  })

  test("then a bare word on comment list, which takes no id, is refused", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list", "open", "--worktree", branch.worktree])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope).type).toBe("UnexpectedArgument")
  })
})
