import { join } from "node:path"
import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

type Listed = {
  readonly id: string
  readonly body: string
  readonly doing?: { readonly body: string }
  readonly answers: ReadonlyArray<{ readonly body: string }>
}

type Refusal = {
  readonly type: string
  readonly suggestion: string
  readonly didYouMean?: string
  readonly known?: ReadonlyArray<string>
  readonly verbs?: ReadonlyArray<string>
  readonly matches?: ReadonlyArray<string>
  readonly reason?: string
}

const listedOf = (envelope: unknown): ReadonlyArray<Listed> =>
  (envelope as { comments: ReadonlyArray<Listed> }).comments

const refusalOf = (envelope: unknown): Refusal => (envelope as { error: Refusal }).error

const comment = { file: "src/api.ts", start: 1, end: 1, body: "why is this here" }

const commented = async (driver: TestDriver) => {
  const branch = await driver.branch.create({ name: "add-a-third-line" })
  await driver.app.runComment({ branch: branch.name, ...comment })
  const id = listedOf((await driver.app.runTake(branch.worktree)).envelope)[0]?.id ?? ""
  return { branch, id }
}

const sendNamed = (driver: TestDriver, branch: string, id: string) =>
  driver.app.run([
    "comment",
    "send",
    "--repo",
    driver.app.repoPath(),
    "--branch",
    branch,
    "--file",
    "src/api.ts",
    "--start",
    "1",
    "--end",
    "1",
    "--body",
    `the comment named ${id}`,
    "--id",
    id,
  ])

describe("when an agent runs a command inside a worktree and names no review", () => {
  test("then comment list answers with the comments of that worktree", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list"], {}, branch.worktree)

    // ASSERT
    expect(result.code).toBe(0)
    expect(listedOf(result.envelope).map((one) => one.body)).toEqual(["why is this here"])
  })

  test("then comment list run from a folder inside the worktree answers with the same comments", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list"], {}, join(branch.worktree, "src"))

    // ASSERT
    expect(result.code).toBe(0)
    expect(listedOf(result.envelope).map((one) => one.body)).toEqual(["why is this here"])
  })

  test("then --branch alone names a branch of the repository the command runs in", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list", "--branch", branch.name], {}, driver.app.repoPath())

    // ASSERT
    expect(result.code).toBe(0)
    expect(listedOf(result.envelope).map((one) => one.body)).toEqual(["why is this here"])
  })
})

describe("when an agent gives a comment id without --id", () => {
  test("then comment doing with a bare id and no --body puts Working on it on the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    const said = await driver.app.run(["comment", "doing", id], {}, branch.worktree)

    // ASSERT
    const [listed] = listedOf((await driver.app.runThreads(branch.name)).envelope)
    expect(said.code).toBe(0)
    expect(listed?.doing?.body).toBe("Working on it")
  })

  test("then comment answer files the answer under the bare id", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    await driver.app.run(["comment", "answer", id, "--worktree", branch.worktree, "--body", "dropped it"])

    // ASSERT
    const [listed] = listedOf((await driver.app.runThreads(branch.name)).envelope)
    expect(listed?.answers.map((one) => one.body)).toEqual(["dropped it"])
  })

  test("then a bare id beside --id is refused as an id given twice", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "doing", id, "--worktree", branch.worktree, "--id", id])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope).type).toBe("IdGivenTwice")
  })

  test("then two bare ids are refused, and the suggestion says to run comment doing once for each id", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch, id } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "doing", id, "another-id", "--worktree", branch.worktree])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope).type).toBe("SeveralIds")
    expect(refusalOf(result.envelope).suggestion).toContain("once for each id")
  })

  test("then a bare word on comment list, which takes no id, is refused", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { branch } = await commented(driver)

    // ACT
    const result = await driver.app.run(["comment", "list", "open", "--worktree", branch.worktree])

    // ASSERT
    expect(result.code).toBe(2)
    expect(refusalOf(result.envelope).type).toBe("UnexpectedArgument")
  })
})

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
    expect(refusalOf(result.envelope).known).toEqual(expect.arrayContaining(["worktree", "wait", "new"]))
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
