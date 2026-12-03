import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { WIDE, diffOf, railText } from "../a-stack-read-in-the-terminal/fixture.ts"
import { GROUPS, SECOND_TESTS, TESTS, chained, changeTests, twoPullRequests } from "./fixture.ts"

describe("when a reviewer opens a chain that names groups in the terminal", () => {
  test("then the layers rail names each group over its files, specs first", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await chained(driver, GROUPS)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const rail = railText(await driver.screen.getFrame())
    expect(rail).toMatch(/What it must do .*invite\.test\.ts.* The logic .*invite\.ts/)
  })
})

describe("when a reviewer comments in a chain's layer and the stack is rebuilt with the same code", () => {
  test("then the terminal shows the comment in that layer's diff of the file", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver, GROUPS)
    await changeTests(driver, stack, SECOND_TESTS)
    await driver.app.runComment({ branch: stack.name, file: TESTS, start: 5, end: 5, body: "name the case it keeps", layer: "1" })
    await driver.branch.rebuildStack(stack, twoPullRequests(SECOND_TESTS))

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    expect(diffOf(await driver.screen.getFrame())).toContain("name the case it keeps")
  })
})
