import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { commented, refusalOf, sendNamed } from "./fixture.ts"

describe("when an agent gives only the start of a comment id", () => {
  test("then comment doing finds the comment by the first eight characters of its id", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    const said = await driver.app.run(["comment", "doing", "--worktree", branch.worktree, "--id", id.slice(0, 8)])

    // ASSERT
    expect(said.code).toBe(0)
    expect(said.envelope).toMatchObject({ doing: { id } })
  })

  test("then a start that fits two comments is refused, and the refusal lists both ids", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })
    await sendNamed(driver, branch.name, "4f1c-first")
    await sendNamed(driver, branch.name, "4f1c-second")

    // ACT
    const result = await driver.app.run([
      "comment",
      "answer",
      "4f1c",
      "--worktree",
      branch.worktree,
      "--body",
      "done",
    ])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope).type).toBe("AmbiguousId")
    expect(refusalOf(result.envelope).matches).toEqual(["4f1c-first", "4f1c-second"])
  })
})

describe("when an agent passes --json to a command that already answers in JSON", () => {
  test("then comment list refuses --json, and the reason says the answer is JSON without the option", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list", "--worktree", branch.worktree, "--json"])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope).type).toBe("RemovedOption")
    expect(refusalOf(result.envelope).reason).toContain("answers in JSON")
  })
})

describe("when an agent writes layers with the --json option an older skill teaches", () => {
  test("then layers set reads the document from --json the way it reads it from --file", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({
      files: [{ path: "src/api.ts", before: ["const a = 1"], after: ["const a = 1", "const b = 2"] }],
    })
    const document = JSON.stringify({
      summary: "One layer",
      layers: [{ title: "Add the second line", spans: [{ path: "src/api.ts", start: 2, end: 2 }] }],
    })

    // ACT
    const written = await driver.app.runPiped(["layers", "set", "--worktree", branch.worktree, "--json", "-"], document)

    // ASSERT
    expect(written.code).toBe(0)
    expect(JSON.stringify((await driver.app.runLayersShow(branch.worktree)).envelope)).toContain(
      "Add the second line",
    )
  })
})

describe("when an agent narrows an answer to ok", () => {
  test("then comment list answers with ok and nothing else", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list", "--worktree", branch.worktree, "--fields", "ok"])

    // ASSERT
    expect(result.code).toBe(0)
    expect(result.envelope).toEqual({ ok: true })
  })

  test("then ok named beside body keeps the body of each comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "take", "--worktree", branch.worktree, "--fields", "ok,body"])

    // ASSERT
    expect(result.code).toBe(0)
    expect(result.envelope).toMatchObject({ ok: true, comments: [{ body: "why is this here" }] })
  })
})
