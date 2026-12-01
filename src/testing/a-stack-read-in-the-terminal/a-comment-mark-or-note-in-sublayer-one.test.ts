import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { type Drafted, HELD, NOTE, WIDE, commentedInModel, diffOf, headerOf, heldInModel, opened, panelOf } from "./fixture.ts"

describe("when a reviewer comments in sublayer 1.1 on a line of the test that sublayer 1.2 rewrote", () => {
  test("then the review panel lists the comment as not picked up, not under the ones the branch moved past", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await commentedInModel(driver)

    // ACT
    await driver.screen.pressTab()

    // ASSERT
    const panel = panelOf(await driver.screen.getFrame())
    expect(panel).toContain("Not picked up")
    expect(panel).not.toContain("The branch moved past these")
    expect(panel.indexOf(NOTE)).toBeGreaterThan(panel.indexOf("Not picked up"))
  })

  test("then opening the comment from the review panel in files mode lands on its line in sublayer 1.1's diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await commentedInModel(driver)
    await driver.screen.pressKeys(["s"])
    await driver.screen.pressTab()

    // ACT
    await driver.screen.pressKeys(["c"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.1")
    const diff = diffOf(frame)
    expect(diff).toContain("toBeDefined()")
    expect(diff.indexOf(NOTE)).toBeGreaterThan(diff.indexOf("toBeDefined()"))
  })
})

describe("when a reviewer marks the test read in sublayer 1.1 of the stack", () => {
  test("then the diff header counts one file of the stack reviewed", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    expect(headerOf(await driver.screen.getFrame())).toContain("1 reviewed")
  })

  test("then files mode counts none of the branch's files reviewed in its header", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)
    await driver.screen.pressKeys(["m"])

    // ACT
    await driver.screen.pressKeys(["s"])

    // ASSERT
    expect(headerOf(await driver.screen.getFrame())).not.toContain("reviewed")
  })
})

describe("when a reviewer holds a note for the author in sublayer 1.1 of somebody else's stack", () => {
  test("then draft list names sublayer 1.1's commit and the line the note was written on in its diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await heldInModel(driver)

    // ASSERT
    const listed = await driver.app.run(["draft", "list", "--repo", driver.repoPath, "--branch", stack.name])
    const drafts = (listed.envelope as { drafts: ReadonlyArray<Drafted> }).drafts
    expect(drafts.map(({ body, layerAt, layerLines }) => ({ body, layerAt, layerLines }))).toEqual([
      { body: HELD, layerAt: stack.commits[0], layerLines: { side: "new", start: 2, end: 2 } },
    ])
  })

  test("then sublayer 1.1's diff shows the held note under the line it was written on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await heldInModel(driver)

    // ACT
    const frame = await driver.screen.getFrame()

    // ASSERT
    const diff = diffOf(frame)
    expect(diff).toContain(HELD)
    expect(diff.indexOf(HELD)).toBeGreaterThan(diff.indexOf("toBeDefined()"))
  })

  test("then sublayer 1.2's diff of the same test does not show the held note", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await heldInModel(driver)

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.2")
    expect(diffOf(frame)).not.toContain(HELD)
  })
})
