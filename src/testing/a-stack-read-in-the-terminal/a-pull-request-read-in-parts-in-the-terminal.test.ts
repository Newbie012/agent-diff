import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import type { CreatedStack, LayersInput } from "../index.ts"
import { ACCEPT_TITLE, HELD, INVITATIONS, MODEL_TITLE, NOTE, WIDE, diffOf, headerOf, opened } from "./fixture.ts"

const OPENING_TITLE = "The test's opening line"

const OPENING = 'test("invites by email", () => {'

const inParts = (stack: CreatedStack): LayersInput => ({
  summary: "The first pull request read in two parts.",
  layers: [
    {
      title: INVITATIONS,
      ref: stack.commits[0] ?? "",
      layers: [
        {
          title: MODEL_TITLE,
          spans: [
            { path: "src/invite.ts", start: 1, end: 3 },
            { path: "src/invite.test.ts", start: 2, end: 3 },
          ],
        },
        { title: OPENING_TITLE, spans: [{ path: "src/invite.test.ts", start: 1, end: 1 }] },
      ],
    },
    { title: ACCEPT_TITLE, ref: stack.name },
  ],
})

const holdComments = async (driver: TestDriver): Promise<void> => {
  await driver.screen.pressKeys([","])
  await driver.screen.pressKeys(["j", "j", "j", "j", "j", "j", "j", "RETURN"])
  await driver.screen.pressEscape()
}

describe("when a reviewer reads part 1.1 of a ranged ticket in the terminal", () => {
  test("then part 1.1's diff of the test folds the opening line part 1.2 holds and names layer 1.2", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver, inParts)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("src/invite.test.ts")
    expect(headerOf(frame)).toContain("in layer 1.1")
    const diff = diffOf(frame)
    expect(diff).toContain("layer 1.2 explains them")
    expect(diff).toContain('expect(invite("a@b.c")).toBeDefined()')
    expect(diff).not.toContain(OPENING)
  })
})

describe("when the agent gets a comment written in part 1.2 of a ranged ticket", () => {
  test("then part 1.2's diff in the terminal shows the comment under the line it was written on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver, inParts)
    await driver.app.runComment({ branch: stack.name, file: "src/invite.test.ts", start: 1, end: 1, body: NOTE, layer: "1.2" })
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.2")
    const diff = diffOf(frame)
    expect(diff.indexOf(NOTE)).toBeGreaterThan(diff.indexOf(OPENING))
  })

  test("then part 1.1's diff of the same test does not show the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver, inParts)
    await driver.app.runComment({ branch: stack.name, file: "src/invite.test.ts", start: 1, end: 1, body: NOTE, layer: "1.2" })

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.1")
    expect(diffOf(frame)).not.toContain(NOTE)
  })
})

describe("when a reviewer holds a note in part 1.2 of a ranged ticket until the review is sent", () => {
  test("then part 1.2's diff shows the held note as waiting to be sent", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver, inParts)
    await driver.screen.open(WIDE)
    await holdComments(driver)
    await driver.screen.pressKeys(["]", "]"])

    // ACT
    await driver.screen.writeComment(HELD)

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.2")
    const diff = diffOf(frame)
    expect(diff).toContain("waiting to be sent")
    expect(diff).toContain(HELD)
  })

  test("then part 1.1's diff of the same test does not show the held note", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver, inParts)
    await driver.screen.open(WIDE)
    await holdComments(driver)
    await driver.screen.pressKeys(["]", "]"])
    await driver.screen.writeComment(HELD)

    // ACT
    await driver.screen.pressKeys(["[", "["])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.1")
    expect(diffOf(frame)).not.toContain(HELD)
  })
})
