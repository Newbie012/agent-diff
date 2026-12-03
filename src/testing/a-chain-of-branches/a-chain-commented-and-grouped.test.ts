import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import {
  GROUPS,
  MODEL_BRANCH,
  MODEL_FILE,
  SECOND_TESTS,
  TESTS,
  THIRD_TESTS,
  chained,
  changeTests,
  layerOf,
  listedOf,
  twoPullRequests,
} from "./fixture.ts"

const commentOnTheSecondTest = (driver: TestDriver, branch: string) =>
  driver.app.runComment({ branch, file: TESTS, start: 5, end: 5, body: "name the case it keeps", layer: "1" })

const holdOnTheFirstTest = (driver: TestDriver, branch: string) =>
  driver.app.run([
    "draft",
    "add",
    "--repo",
    driver.repoPath,
    "--branch",
    branch,
    "--file",
    TESTS,
    "--start",
    "2",
    "--end",
    "2",
    "--body",
    "name the address it checks",
    "--layer",
    "1",
  ])

describe("when the reviewer comments in a chain's layer and the stack is rebuilt with the same code", () => {
  test("then comment list keeps the thread in that layer, by its branch, on the lines it was written on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    await changeTests(driver, stack, SECOND_TESTS)
    await commentOnTheSecondTest(driver, stack.name)

    // ACT
    await driver.branch.rebuildStack(stack, twoPullRequests(SECOND_TESTS))

    // ASSERT
    expect(await listedOf(driver, stack)).toMatchObject([
      { layerKey: MODEL_BRANCH, layerAddress: "1", layerLines: { side: "new", start: 5, end: 5 } },
    ])
  })

  test("then layers show counts the open thread in the layer it was written in", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    await changeTests(driver, stack, SECOND_TESTS)
    await commentOnTheSecondTest(driver, stack.name)

    // ACT
    await driver.branch.rebuildStack(stack, twoPullRequests(SECOND_TESTS))

    // ASSERT
    expect((await layerOf(driver, stack, "1"))?.open).toBe(1)
  })
})

describe("when the lines a comment in a chain's layer was written on change", () => {
  test("then comment list marks the thread outdated in its layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    await changeTests(driver, stack, SECOND_TESTS)
    await commentOnTheSecondTest(driver, stack.name)

    // ACT
    await changeTests(driver, stack, THIRD_TESTS)

    // ASSERT
    expect(await listedOf(driver, stack)).toMatchObject([{ layerKey: MODEL_BRANCH, layerOutdated: true }])
  })
})

describe("when the reviewer holds a draft in a chain's layer and the stack is rebuilt with the same code", () => {
  test("then draft list keeps the draft in that layer, by its branch", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    await holdOnTheFirstTest(driver, stack.name)

    // ACT
    await driver.branch.rebuildStack(stack, twoPullRequests())

    // ASSERT
    const listed = await driver.app.run(["draft", "list", "--repo", driver.repoPath, "--branch", stack.name])
    expect((listed.envelope as { drafts: ReadonlyArray<unknown> }).drafts).toMatchObject([
      { layerKey: MODEL_BRANCH, layerLines: { side: "new", start: 2, end: 2 } },
    ])
  })
})

describe("when a chain names groups of files", () => {
  test("then layers show lists each layer's files group by group", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await chained(driver, GROUPS)

    // ASSERT
    expect((await layerOf(driver, stack, "1"))?.files).toEqual([TESTS, MODEL_FILE])
  })

  test("then layers show names each group that holds a file of the layer, with its files", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await chained(driver, GROUPS)

    // ASSERT
    expect((await layerOf(driver, stack, "1"))?.groups).toEqual([
      { title: "What it must do", note: "The specs: read these first.", files: [TESTS] },
      { title: "The logic", files: [MODEL_FILE] },
    ])
  })
})
