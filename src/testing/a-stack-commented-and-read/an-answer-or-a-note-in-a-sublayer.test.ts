import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { REWRITTEN, commentOnARewrittenLine, draftIn, draftsOf, sectionsOf, stacked, takenOf } from "./fixture.ts"

describe("when the agent answers a comment written in a sublayer on a line a later sublayer rewrote", () => {
  test("then comment list files the thread as answered, where the reviewer's pile of threads counts it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await commentOnARewrittenLine(driver, stack)
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)

    // ACT
    await driver.app.runAnswer({ worktree: stack.worktree, id: taken?.id ?? "", body: "it checks the email now" })

    // ASSERT
    const listed = sectionsOf((await driver.app.run(["comment", "list", "--worktree", stack.worktree])).envelope)
    expect(listed.map(({ body, section }) => ({ body, section }))).toEqual([{ body: REWRITTEN, section: "answered" }])
  })
})

describe("when the reviewer holds a note in the earlier sublayer of somebody else's stack", () => {
  test("then draft list names the sublayer's commit and the lines the note was written on in its diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await draftIn(driver, stack, "1.1")

    // ASSERT
    const listed = await driver.app.run(["draft", "list", "--repo", driver.repoPath, "--branch", stack.name])
    expect(draftsOf(listed.envelope)).toMatchObject([
      {
        file: "src/invite.test.ts",
        start: 4,
        end: 4,
        layerAt: stack.commits[0],
        layerLines: { side: "new", start: 3, end: 3 },
      },
    ])
  })

  test("then draft send posts the note on the line where it sits at the pull request's head", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await draftIn(driver, stack, "1.1")
    await driver.forge.holds([{ branch: stack.name, author: "dana", head: stack.commits[2] ?? "" }])

    // ACT
    const sent = await driver.app.run(["draft", "send", "--repo", driver.repoPath, "--branch", stack.name])

    // ASSERT
    expect(sent.code).toBe(0)
    const posted = await driver.forge.posted()
    expect(posted?.comments.map(({ path, line }) => ({ path, line }))).toEqual([{ path: "src/invite.test.ts", line: 4 }])
  })
})

describe("when the reviewer holds a note in a sublayer of somebody else's stack on a line a later sublayer rewrote", () => {
  test("then draft send keeps the note held and names it, since the pull request's diff has no line for it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await draftIn(driver, stack, "1.1", 2)
    await driver.forge.holds([{ branch: stack.name, author: "dana", head: stack.commits[2] ?? "" }])

    // ACT
    const sent = await driver.app.run(["draft", "send", "--repo", driver.repoPath, "--branch", stack.name])

    // ASSERT
    const said = sent.envelope as { ok: boolean; error: { type: string; kept: ReadonlyArray<string> } }
    expect(said.ok).toBe(false)
    expect(said.error.type).toBe("NoLineAtHead")
    expect(said.error.kept).toHaveLength(1)
    expect(await driver.forge.posted()).toBeUndefined()
    const listed = await driver.app.run(["draft", "list", "--repo", driver.repoPath, "--branch", stack.name])
    expect(draftsOf(listed.envelope)).toHaveLength(1)
  })
})
