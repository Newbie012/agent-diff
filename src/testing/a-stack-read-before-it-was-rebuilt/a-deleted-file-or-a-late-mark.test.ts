import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { LEGACY, MODEL_BRANCH, MODEL_FILE, MOVED_MODEL_FILE, SECOND_TEST, blobIn, byCommit, deletedEarlyInItsSection, deletingStack, layerOf, markInSecondAsThePageDoes, rebuilt, sectionOfTwoCommits, stacked } from "./fixture.ts"

describe("when the reviewer marks read on the page a file a sublayer of the stack deletes", () => {
  test("then layers show lists the deleted file read in that sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack({ name: "team-invitations", commits: deletingStack() })
    await driver.app.runLayersSet(stack.worktree, byCommit(stack))

    // ACT
    await markInSecondAsThePageDoes(driver, stack, LEGACY)

    // ASSERT
    expect((await layerOf(driver, stack, "2"))?.read).toContain(LEGACY)
  })
})

describe("when the agent rebuilds a stack whose sublayer deletes a file the reviewer read there on the page", () => {
  test("then layers show lists the deleted file read in the rebuilt sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack({ name: "team-invitations", commits: deletingStack() })
    await driver.app.runLayersSet(stack.worktree, byCommit(stack))
    await markInSecondAsThePageDoes(driver, stack, LEGACY)

    // ACT
    const again = await driver.branch.rebuildStack(stack, deletingStack())
    await driver.app.runLayersSet(again.worktree, byCommit(again))

    // ASSERT
    expect((await layerOf(driver, again, "2"))?.read).toContain(LEGACY)
  })

  test("then a mark an older adiff wrote with no blob for the deleted file reads it in the rebuilt sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack({ name: "team-invitations", commits: deletingStack() })
    await driver.app.runLayersSet(stack.worktree, byCommit(stack))
    const deletedMark = JSON.stringify({ rangeMarks: { [`${stack.commits[1] ?? ""}:${LEGACY}`]: "0000000000" } })
    await driver.agent.setStoreFile(stack.worktree, "state.json", deletedMark)

    // ACT
    const again = await driver.branch.rebuildStack(stack, deletingStack())
    await driver.app.runLayersSet(again.worktree, byCommit(again))

    // ASSERT
    expect((await layerOf(driver, again, "2"))?.read).toContain(LEGACY)
  })
})

describe("when a mark reaches the store after adiff already turned the older marks into lines", () => {
  test("then layers show lists the file that mark covers read once the stack is rebuilt with the file moved", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    const blob = await blobIn(driver, stack, MODEL_FILE)
    const written = JSON.stringify({ rangeMarks: { [`${MODEL_BRANCH}:${MODEL_FILE}`]: blob }, readLines: {} })
    await driver.agent.setStoreFile(stack.worktree, "state.json", written)

    // ACT
    const again = await rebuilt(driver, stack, MOVED_MODEL_FILE, SECOND_TEST)

    // ASSERT
    expect((await layerOf(driver, again, "1"))?.read).toEqual([MOVED_MODEL_FILE])
  })
})

describe("when a mark an older adiff wrote with no blob covers a file deleted by the first of two commits in its sublayer", () => {
  test("then layers show lists the deleted file read in the rebuilt sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack({ name: "team-invitations", commits: deletedEarlyInItsSection() })
    await driver.app.runLayersSet(stack.worktree, sectionOfTwoCommits(stack))
    const deletedMark = JSON.stringify({ rangeMarks: { [`${stack.commits[2] ?? ""}:${LEGACY}`]: "0000000000" } })
    await driver.agent.setStoreFile(stack.worktree, "state.json", deletedMark)

    // ACT
    const again = await driver.branch.rebuildStack(stack, deletedEarlyInItsSection())
    await driver.app.runLayersSet(again.worktree, sectionOfTwoCommits(again))

    // ASSERT
    expect((await layerOf(driver, again, "2"))?.read).toContain(LEGACY)
  })
})
