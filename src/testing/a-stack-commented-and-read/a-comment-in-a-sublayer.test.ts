import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { INVITATIONS, MAIL_TITLE, REWRITTEN, commentOnARewrittenLine, layersOf, listedOf, sectionsOf, stacked, takenOf } from "./fixture.ts"

describe("when the reviewer sends a comment in a sublayer of a stack", () => {
  test("then comment take hands the agent the comment at its head lines with the sublayer's address and commit", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await driver.app.runComment({
      branch: stack.name,
      file: "src/mail.ts",
      start: 2,
      end: 2,
      body: "deliver what, exactly",
      layer: "1.2",
    })

    // ASSERT
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)
    expect(taken).toMatchObject({
      file: "src/mail.ts",
      start: 2,
      end: 2,
      layer: MAIL_TITLE,
      layerAddress: "1.2",
      ticket: INVITATIONS,
      layerAt: stack.commits[1],
    })
  })

  test("then comment resolve settles the comment by the id the agent was handed", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await driver.app.runComment({
      branch: stack.name,
      file: "src/mail.ts",
      start: 2,
      end: 2,
      body: "deliver what, exactly",
      layer: "1.2",
    })
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)

    // ACT
    await driver.app.run(["comment", "resolve", "--worktree", stack.worktree, "--id", taken?.id ?? ""])

    // ASSERT
    const listed = listedOf((await driver.app.run(["comment", "list", "--worktree", stack.worktree])).envelope)
    expect(listed.map(({ id, settled }) => ({ id, settled }))).toEqual([{ id: taken?.id, settled: true }])
  })

  test("then layers show counts the open thread in that sublayer and in no other layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await driver.app.runComment({
      branch: stack.name,
      file: "src/invite.test.ts",
      start: 3,
      end: 3,
      body: "what does sent() count",
      layer: "1.2",
    })

    // ASSERT
    const layers = layersOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(layers.map((layer) => ({ address: layer.address, open: layer.open }))).toEqual([
      { address: "1.1", open: 0 },
      { address: "1.2", open: 1 },
      { address: "2", open: 0 },
    ])
  })
})

describe("when the reviewer comments on a file the stack writes twice, in the earlier sublayer", () => {
  test("then comment send reads the lines in the earlier sublayer's diff and the agent takes them where they sit at the head", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await driver.app.runComment({
      branch: stack.name,
      file: "src/invite.test.ts",
      start: 3,
      end: 3,
      body: "close the test after the email check",
      layer: "1.1",
    })

    // ASSERT
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)
    expect(taken).toMatchObject({ file: "src/invite.test.ts", start: 4, end: 4, layerAddress: "1.1" })
  })

  test("then comment list names the lines the comment was written on in the earlier sublayer's diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await driver.app.runComment({
      branch: stack.name,
      file: "src/invite.test.ts",
      start: 3,
      end: 3,
      body: "close the test after the email check",
      layer: "1.1",
    })

    // ASSERT
    const listed = await driver.app.run(["comment", "list", "--worktree", stack.worktree])
    expect(listedOf(listed.envelope)).toMatchObject([
      { start: 4, end: 4, layerAddress: "1.1", layerLines: { side: "new", start: 3, end: 3 } },
    ])
  })
})

describe("when the reviewer comments in a sublayer on a line of the test that a later sublayer rewrote", () => {
  test("then layers show counts the open thread in the sublayer it was written in", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await commentOnARewrittenLine(driver, stack)

    // ASSERT
    const layers = layersOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(layers.map((layer) => ({ address: layer.address, open: layer.open }))).toEqual([
      { address: "1.1", open: 1 },
      { address: "1.2", open: 0 },
      { address: "2", open: 0 },
    ])
  })

  test("then layers show counts the thread on the test's part of that sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await commentOnARewrittenLine(driver, stack)

    // ASSERT
    const layers = layersOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    const parts = layers.find((layer) => layer.address === "1.1")?.parts ?? []
    expect(parts.find((part) => part.path === "src/invite.test.ts")?.open).toBe(1)
  })

  test("then comment list files the thread as not picked up, not among the ones the branch moved past", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await commentOnARewrittenLine(driver, stack)

    // ASSERT
    const listed = sectionsOf((await driver.app.run(["comment", "list", "--worktree", stack.worktree])).envelope)
    expect(listed.map(({ body, section }) => ({ body, section }))).toEqual([{ body: REWRITTEN, section: "filed" }])
  })
})
