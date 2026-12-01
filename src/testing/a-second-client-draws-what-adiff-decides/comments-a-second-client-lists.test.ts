import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { TALL, before, commentOn, commentsOf, layersOf, oneFile, twoLayers } from "./fixture.ts"

describe("when a second client lists a comment the agent answered", () => {
  test("then comment list gives the comment's mark, panel section and whether it can be settled", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    const sent = await commentOn(driver, branch.worktree, 3, "why this name")

    // ACT
    await driver.app.run(["comment", "answer", "--worktree", branch.worktree, "--id", sent.id, "--body", "renamed it"])
    const answered = (await commentsOf(driver, branch.worktree))[0]
    await driver.app.run(["comment", "read", "--worktree", branch.worktree, "--id", sent.id])
    const read = (await commentsOf(driver, branch.worktree))[0]

    // ASSERT
    expect(sent).toMatchObject({ stand: "filed", section: "filed", about: "line", movedPast: false, settleable: false })
    expect(answered).toMatchObject({ stand: "answered", section: "answered", settleable: false })
    expect(read).toMatchObject({ stand: "answered", settleable: true })
  })
})

describe("when a file holds one answered comment and one the agent has not picked up", () => {
  test("then comment list marks the file with the louder answered mark", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    const answered = await commentOn(driver, branch.worktree, 3, "why this name")
    await commentOn(driver, branch.worktree, 11, "two at once")

    // ACT
    await driver.app.run(["comment", "answer", "--worktree", branch.worktree, "--id", answered.id, "--body", "renamed it"])

    // ASSERT
    const listed = await driver.app.run(["comment", "list", "--worktree", branch.worktree])
    expect((listed.envelope as { files: unknown }).files).toEqual([{ path: TALL, open: 2, settled: 0, stand: "answered" }])
  })
})

describe("when the agent asks one comment back and answers two others", () => {
  test("then comment list counts one question and two comments with an answer to read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    const asked = await commentOn(driver, branch.worktree, 3, "why this name")
    const first = await commentOn(driver, branch.worktree, 11, "two at once")
    const second = await commentOn(driver, branch.worktree, 12, "and this one")

    // ACT
    await driver.app.run(["comment", "answer", "--worktree", branch.worktree, "--id", asked.id, "--body", "keep it or rename it?", "--question"])
    await driver.app.run(["comment", "answer", "--worktree", branch.worktree, "--id", first.id, "--body", "split them"])
    await driver.app.run(["comment", "answer", "--worktree", branch.worktree, "--id", second.id, "--body", "dropped it"])

    // ASSERT
    const listed = await driver.app.run(["comment", "list", "--worktree", branch.worktree])
    expect((listed.envelope as { counts: unknown }).counts).toEqual({ asked: 1, unread: 2 })
  })

  test("then comment list stops counting an answer once the reviewer has read it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    const first = await commentOn(driver, branch.worktree, 11, "two at once")
    const second = await commentOn(driver, branch.worktree, 12, "and this one")
    await driver.app.run(["comment", "answer", "--worktree", branch.worktree, "--id", first.id, "--body", "split them"])
    await driver.app.run(["comment", "answer", "--worktree", branch.worktree, "--id", second.id, "--body", "dropped it"])

    // ACT
    await driver.app.run(["comment", "read", "--worktree", branch.worktree, "--id", first.id])

    // ASSERT
    const listed = await driver.app.run(["comment", "list", "--worktree", branch.worktree])
    expect((listed.envelope as { counts: unknown }).counts).toEqual({ asked: 0, unread: 1 })
  })
})

describe("when a second client lists a request for a reading order", () => {
  test("then comment list says the request is about the whole branch and in no layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, { summary: "The whole file", layers: [{ title: "All of it", spans: [{ path: TALL, start: 1, end: 99 }] }] })

    // ACT
    await driver.app.run(["layers", "ask", "--worktree", branch.worktree])

    // ASSERT
    const [asked] = await commentsOf(driver, branch.worktree)
    expect(asked).toMatchObject({ about: "branch", layers: [] })
    expect((await layersOf(driver, branch.worktree))[0]).toMatchObject({ open: 0 })
  })
})

describe("when the code under a comment is removed from the branch", () => {
  test("then comment list says the comment has moved past the diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await commentOn(driver, branch.worktree, 3, "why this name")

    // ACT
    await driver.branch.setFile(branch, TALL, before.slice(0, 2).concat(before.slice(3)))

    // ASSERT
    expect((await commentsOf(driver, branch.worktree))[0]).toMatchObject({ movedPast: true, section: "movedOn" })
  })
})

describe("when the only open comment on a file is one the branch moved past", () => {
  test("then comment list marks no file, since no line in the diff draws that comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await commentOn(driver, branch.worktree, 3, "why this name")

    // ACT
    await driver.branch.setFile(branch, TALL, before.slice(0, 2).concat(before.slice(3)))

    // ASSERT
    const listed = await driver.app.run(["comment", "list", "--worktree", branch.worktree])
    expect((listed.envelope as { files: unknown }).files).toEqual([])
  })

  test("then layers show counts no open comment in the part that held its line", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)
    await commentOn(driver, branch.worktree, 11, "two at once")

    // ACT
    await driver.branch.setFile(branch, TALL, before)

    // ASSERT
    const [comment] = await commentsOf(driver, branch.worktree)
    expect(comment).toMatchObject({ movedPast: true, layers: [2] })
    for (const layer of await layersOf(driver, branch.worktree)) {
      expect(layer).toMatchObject({ open: 0 })
      for (const part of layer.parts) expect(part).toMatchObject({ open: 0 })
    }
  })
})
