import { describe, expect, test } from "@effect/vitest"
import { syntaxTheme } from "../../tui/index.ts"
import { TestDriver } from "../index.ts"
import { MODEL_FILE, MOVED_MODEL_FILE, RENAMED_SECOND_TEST, SECOND_TEST, TESTS, WIDE, blobIn, layerOf, markRead, markedByAnOlderAdiff, partlyReadTests, railRows, rebuilt, stacked } from "./fixture.ts"

describe("when the agent rebuilds a stack and moves a file the reviewer read to another folder", () => {
  test("then layers show lists the moved file read in its sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, MODEL_FILE)

    // ACT
    const again = await rebuilt(driver, stack, MOVED_MODEL_FILE, SECOND_TEST)

    // ASSERT
    expect((await layerOf(driver, again, "1"))?.read).toEqual([MOVED_MODEL_FILE])
  })
})

describe("when the agent rebuilds a stack and renames one of the two tests in a file the reviewer read", () => {
  test("then layers show lists the test file as partly read, one block of two", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, TESTS)

    // ACT
    const again = await rebuilt(driver, stack, MODEL_FILE, RENAMED_SECOND_TEST)

    // ASSERT
    const layer = await layerOf(driver, again, "1")
    expect(layer?.read).toEqual([])
    expect(layer?.partly).toMatchObject([{ path: TESTS, read: 1, total: 2 }])
  })
})

describe("when the reviewer marks a test file the rebuilt stack left partly read", () => {
  test("then layers show lists the test file read and no longer partly read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, TESTS)
    const again = await rebuilt(driver, stack, MODEL_FILE, RENAMED_SECOND_TEST)

    // ACT
    await markRead(driver, again, TESTS)

    // ASSERT
    const layer = await layerOf(driver, again, "1")
    expect(layer?.read).toEqual([TESTS])
    expect(layer?.partly).toEqual([])
  })
})

describe("when the reviewer unmarks a moved file the rebuilt stack reads as read by its blocks", () => {
  test("then layers show lists the moved file unread", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, MODEL_FILE)
    const again = await rebuilt(driver, stack, MOVED_MODEL_FILE, SECOND_TEST)

    // ACT
    await markRead(driver, again, MOVED_MODEL_FILE)

    // ASSERT
    const layer = await layerOf(driver, again, "1")
    expect(layer?.read).toEqual([])
    expect(layer?.partly).toEqual([])
  })
})

describe("when a file was marked read in a sublayer by an older adiff and the stack is rebuilt with the file moved", () => {
  test("then layers show lists the moved file read in its sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    const blob = await blobIn(driver, stack, MODEL_FILE)
    await driver.agent.setStoreFile(stack.worktree, "state.json", markedByAnOlderAdiff(MODEL_FILE, blob))

    // ACT
    const again = await rebuilt(driver, stack, MOVED_MODEL_FILE, SECOND_TEST)

    // ASSERT
    expect((await layerOf(driver, again, "1"))?.read).toEqual([MOVED_MODEL_FILE])
  })
})

describe("when the reviewer opens a stack whose rebuild left a test file partly read, in the terminal", () => {
  test("then the layers rail follows the test file's name with its one new block", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await partlyReadTests(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const rail = railRows(await driver.screen.getFrame())
    expect(rail.find((row) => row.includes("invite.test.ts"))).toContain("invite.test.ts 1 new")
  })

  test("then the diff draws the test the reviewer read without the colours of code, and the renamed test in them", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await partlyReadTests(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const strings = (await driver.screen.findForeground(syntaxTheme.string.fg)).join("\n")
    expect(await driver.screen.getFrame()).toContain('test("invites by email", () => {')
    expect(strings).toContain("should keep the email as typed")
    expect(strings).not.toContain("invites by email")
  })
})
