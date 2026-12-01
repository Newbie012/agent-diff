import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { LONG_AFTER, LONG_BEFORE, headerOf, nested, paneOf, reading, shrunk, twoPartsOfOneHunk } from "./fixture.ts"

describe("when another part claims eight lines in a row inside the hunk a part shows", () => {
  test("then the folded run names the other part by its address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({
      files: [{ path: "src/long.ts", before: LONG_BEFORE, after: LONG_AFTER }],
    })
    await driver.app.runLayersSet(branch.worktree, twoPartsOfOneHunk)

    // ACT
    await driver.screen.open({ width: 150, height: 30, review: true })

    // ASSERT
    expect(await driver.screen.getFrame()).toContain("8 changed lines · layer 1.2 explains them")
  })
})

describe("when a ticket folded shut holds an open comment on a deleted line of a part's file", () => {
  test("then the ticket's count line shows the comment the part's file row showed", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(shrunk)
    await driver.app.runLayersSet(branch.worktree, nested)
    await driver.app.runComment({
      branch: branch.name,
      file: "src/mail.ts",
      start: 2,
      end: 2,
      side: "old",
      body: "where did the queue go",
    })
    await driver.screen.open({ width: 160, height: 40, review: true })
    await driver.screen.pressKeys(["]"])

    // ACT
    await driver.screen.pressKeys(["h", "h"])

    // ASSERT
    expect(paneOf(await driver.screen.getFrame())).toMatch(/0\/3 parts · 1\S/)
  })
})

describe("when a ticket is open and one of its parts holds an open comment", () => {
  test("then the ticket's count line shows no comment count, because the part's own row shows the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await reading(driver)
    await driver.app.runComment({ branch: branch.name, file: "src/mail.ts", start: 2, end: 2, body: "name the queue" })

    // ACT
    await driver.screen.open({ width: 160, height: 40, review: true })

    // ASSERT
    const pane = paneOf(await driver.screen.getFrame())
    expect(pane).toContain("0/3 parts")
    expect(pane).not.toMatch(/0\/3 parts · /)
  })
})

describe("when the reviewer opens a ticket folded shut and presses the opening key again", () => {
  test("then the second press opens the part and lists the part's file", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 160, height: 40, review: true })
    await driver.screen.pressKeys(["]", "h", "h", "l"])
    expect(paneOf(await driver.screen.getFrame())).not.toContain("model.ts")

    // ACT
    await driver.screen.pressKeys(["l"])

    // ASSERT
    expect(paneOf(await driver.screen.getFrame())).toContain("model.ts")
  })
})

describe("when the reviewer reads a plain layer of a document with tickets", () => {
  test("then the header names the layer with no part and counts the file within the layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 160, height: 40, review: true })

    // ACT
    await driver.screen.pressKeys(["]", "]", "]", "]"])

    // ASSERT
    const header = headerOf(await driver.screen.getFrame())
    expect(header).toContain("layer 3 of 3  1 of 1 in layer 3")
    expect(header).not.toContain("· part")
    expect(header).not.toContain("file 5 of 5")
  })

  test("then marking the last file of a plain layer names the ticket's first part as next", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 160, height: 40, review: true })

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    expect(await driver.screen.getFrame()).toContain("marked src/plumbing.ts · Layer 1 read · next 2.1 The model")
  })

  test("then marking and moving on names the finished layer and the next one too", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 160, height: 40, review: true })

    // ACT
    await driver.screen.pressKeys(["M"])

    // ASSERT
    expect(await driver.screen.getFrame()).toContain("marked src/plumbing.ts · Layer 1 read · next 2.1 The model")
  })

  test("then marking the last file of the last layer names the layer read and nothing next", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 160, height: 40, review: true })
    await driver.screen.pressKeys(["]", "]", "]", "]"])

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(frame).toContain("marked src/roles.ts · Layer 3 read")
    expect(frame).not.toContain("Layer 3 read · next")
  })
})
