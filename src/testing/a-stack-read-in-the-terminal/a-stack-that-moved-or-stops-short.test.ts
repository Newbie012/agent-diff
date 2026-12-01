import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import type { CreatedStack, LayersInput } from "../index.ts"
import { ACCEPT, ACCEPT_TITLE, MAIL_TITLE, MODEL_TITLE, NOTE, WIDE, between, commentedInModel, diffOf, headerOf, listedOf, opened, railOf, railText, short } from "./fixture.ts"

describe("when the branch a layer of the stack names moves after the layers were set", () => {
  test("then the rail marks the layers stale and names the layer whose ref moved", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)
    await driver.branch.changeAndCommit(stack, "src/accept.ts", [...ACCEPT, "export const decline = () => {}"], "Decline too")

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    expect(railText(await driver.screen.getFrame())).toContain("stale, layer 2 moved")
  })
})

const stoppingShort = (stack: CreatedStack): LayersInput => ({
  layers: [
    { title: MODEL_TITLE, ref: stack.commits[0] ?? "" },
    { title: MAIL_TITLE, ref: stack.commits[1] ?? "" },
  ],
})

describe("when the last layer of the stack stops short of the branch head", () => {
  test("then the rail names the commit the stack ends at", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver, stoppingShort)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    expect(railText(await driver.screen.getFrame())).toContain(`stack ends at ${short(stack.commits[1])}`)
  })
})

describe("when a reviewer comments on a line of the test in sublayer 1.1's diff", () => {
  test("then comment list names the comment with sublayer 1.1's address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await commentedInModel(driver)

    // ASSERT
    const listed = listedOf((await driver.app.run(["comment", "list", "--worktree", stack.worktree])).envelope)
    expect(listed.map(({ body, layerAddress }) => ({ body, layerAddress }))).toEqual([{ body: NOTE, layerAddress: "1.1" }])
  })

  test("then sublayer 1.1's diff shows the comment under the line it was written on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await commentedInModel(driver)

    // ACT
    const frame = await driver.screen.getFrame()

    // ASSERT
    const diff = diffOf(frame)
    expect(diff).toContain(NOTE)
    expect(diff.indexOf(NOTE)).toBeGreaterThan(diff.indexOf("toBeDefined()"))
  })

  test("then sublayer 1.2's diff of the same test does not show the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await commentedInModel(driver)

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.2")
    expect(diffOf(frame)).not.toContain(NOTE)
  })
})

describe("when a reviewer marks the test read in sublayer 1.1", () => {
  test("then the rail marks the test read under sublayer 1.1 and unread under sublayer 1.2", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    const rail = railOf(await driver.screen.getFrame())
    expect(between(rail, `1.1 ${MODEL_TITLE}`, `1.2 ${MAIL_TITLE}`)).toMatch(/✓\s+invite\.test\.ts/)
    expect(between(rail, `1.2 ${MAIL_TITLE}`, `2 ${ACCEPT_TITLE}`)).not.toMatch(/✓\s+invite\.test\.ts/)
  })

  test("then layers show lists the test as read in sublayer 1.1 only", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    const shown = await driver.app.runLayersShow(stack.worktree)
    const layers = (shown.envelope as { layers: { layers: ReadonlyArray<{ address: string; read?: ReadonlyArray<string> }> } }).layers.layers
    expect(layers.map(({ address, read }) => ({ address, read }))).toEqual([
      { address: "1.1", read: ["src/invite.test.ts"] },
      { address: "1.2", read: [] },
      { address: "2", read: [] },
    ])
  })
})
