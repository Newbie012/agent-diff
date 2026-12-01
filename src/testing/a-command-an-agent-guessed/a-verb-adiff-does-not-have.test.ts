import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { commented, refusalOf } from "./fixture.ts"

describe("when an agent guesses a verb or an option adiff does not have", () => {
  test("then layers get is refused, and the refusal names layers show", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["layers", "get", "--worktree", branch.worktree])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope)).toMatchObject({ type: "UnknownCommand", didYouMean: "layers show" })
    expect(refusalOf(result.envelope).verbs).toContain("layers set")
    expect(refusalOf(result.envelope).suggestion).toContain("Did you mean `adiff layers show`?")
  })

  test("then --comment on comment answer is refused, and the refusal names --id", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    const result = await driver.app.run([
      "comment",
      "answer",
      "--worktree",
      branch.worktree,
      "--comment",
      id,
      "--body",
      "done",
    ])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope)).toMatchObject({ type: "UnknownOption", didYouMean: "id" })
    expect(refusalOf(result.envelope).suggestion).toContain("Did you mean `--id`?")
  })

  test("then --base on comment take is refused, and the refusal lists the options comment take has", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "take", "--worktree", branch.worktree, "--base", "main"])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope).type).toBe("UnknownOption")
    expect(refusalOf(result.envelope).known).toEqual(expect.arrayContaining(["worktree", "wait"]))
    expect(refusalOf(result.envelope).known).not.toContain("json")
  })
})

describe("when an agent asks who a command is for", () => {
  test("then describe marks comment resolve for the reviewer and comment take for the agent", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const result = await driver.app.runDescribe()

    // ASSERT
    const commands = (result.envelope as { commands: ReadonlyArray<{ name: string; audience: string }> }).commands
    const audienceOf = (name: string) => commands.find((one) => one.name === name)?.audience
    expect(audienceOf("comment resolve")).toBe("reviewer")
    expect(audienceOf("comment take")).toBe("agent")
    expect(audienceOf("comment list")).toBe("anyone")
  })

  test("then the help of comment resolve says the command is for the reviewer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const result = await driver.app.run(["comment", "resolve", "--help"])

    // ASSERT
    expect(result.stdout).toContain("For the reviewer")
  })

  test("then the list of every command marks comment resolve as the reviewer's and leaves comment take plain", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const result = await driver.app.run(["--help"])

    // ASSERT
    const lineOf = (name: string) => result.stdout.split("\n").find((line) => line.trimStart().startsWith(name)) ?? ""
    expect(lineOf("comment resolve")).toContain("[reviewer]")
    expect(lineOf("comment take")).not.toContain("[reviewer]")
  })
})
