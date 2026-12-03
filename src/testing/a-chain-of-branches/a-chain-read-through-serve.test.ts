import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { SECOND_TESTS, chained, changeTests } from "./fixture.ts"

type Ranged = { readonly layers: { readonly layers: ReadonlyArray<{ readonly at?: string; readonly from?: string }> } }

const rangesOf = (envelope: unknown) =>
  (envelope as Ranged).layers.layers.map((layer) => ({ at: layer.at, from: layer.from }))

describe("when a lower branch of a chain is changed and merged up while one adiff serve keeps answering", () => {
  test("then layers show through serve reads every layer at the commits a fresh adiff reads them at", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    const served = driver.app.serve()
    const before = await served.ask(["layers", "show", "--worktree", stack.worktree])

    // ACT
    await changeTests(driver, stack, SECOND_TESTS)

    // ASSERT
    const after = await served.ask(["layers", "show", "--worktree", stack.worktree])
    const alone = await driver.app.run(["layers", "show", "--worktree", stack.worktree])
    expect(rangesOf(after.answer)).toEqual(rangesOf(alone.envelope))
    expect(rangesOf(after.answer)).not.toEqual(rangesOf(before.answer))
  })
})
