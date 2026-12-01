import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { type Layer, MODEL_BRANCH, RENAMED_MODEL, layersOf, markRead, pathsOf, progressOf, readIn, stacked } from "./fixture.ts"

describe("when the reviewer marks a file read in one sublayer of a stack", () => {
  test("then layers show lists the file read in that sublayer only", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await markRead(driver, stack, "src/invite.test.ts", "1.1")

    // ASSERT
    const layers = layersOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(readIn(layers, "1.1")).toEqual(["src/invite.test.ts"])
    expect(readIn(layers, "1.2")).toEqual([])
  })

  test("then review progress counts one stack entry read and leaves the branch's files unread", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await markRead(driver, stack, "src/invite.test.ts", "1.1")

    // ASSERT
    const progress = progressOf((await driver.app.runProgress(stack.name)).envelope)
    expect(progress.stack).toEqual({ read: 1, total: 5 })
    expect(progress.reviewed).toEqual([])
  })
})

describe("when the agent force-pushes a sublayer whose file the reviewer marked read", () => {
  test("then layers show lists the file unread in that sublayer and names the sublayer moved", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, "src/invite.ts", "1.1")
    await markRead(driver, stack, "src/mail.ts", "1.2")

    // ACT
    await driver.branch.forcePush(stack, { branch: MODEL_BRANCH, files: [{ path: "src/invite.ts", lines: RENAMED_MODEL }] })

    // ASSERT
    const shown = (await driver.app.runLayersShow(stack.worktree)).envelope as {
      layers: { stale: boolean; moved: ReadonlyArray<{ address: string }>; layers: ReadonlyArray<Layer> }
    }
    expect(shown.layers.stale).toBe(true)
    expect(shown.layers.moved.map((one) => one.address)).toEqual(["1.1"])
    expect(readIn(shown.layers.layers, "1.1")).toEqual([])
    expect(readIn(shown.layers.layers, "1.2")).toEqual(["src/mail.ts"])
  })
})

describe("when a stack of branches is reviewed with no base set", () => {
  test("then patch show reads the branch's diff from the stack's bottom", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree])

    // ASSERT
    expect(pathsOf(shown.envelope)).toEqual(["src/accept.ts", "src/invite.test.ts", "src/invite.ts", "src/mail.ts"])
  })

  test("then patch show --layer 1.1 reads the first pull request from the stack's bottom", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1.1"])

    // ASSERT
    expect(pathsOf(shown.envelope)).toEqual(["src/invite.test.ts", "src/invite.ts"])
  })
})

describe("when the reviewer sets a base on a stack of branches", () => {
  test("then patch show reads the branch's diff from the base the reviewer set", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await driver.app.run(["base", "set", "--worktree", stack.worktree, "--base", MODEL_BRANCH])

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree])

    // ASSERT
    expect(pathsOf(shown.envelope)).toEqual(["src/accept.ts", "src/invite.test.ts", "src/mail.ts"])
  })
})
