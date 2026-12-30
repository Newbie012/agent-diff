import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

type Listed = {
  readonly comments: ReadonlyArray<{
    readonly id: string
    readonly body: string
    readonly unread: number
    readonly settled: boolean
  }>
}

const listedIn = (envelope: unknown): Listed["comments"] => (envelope as Listed).comments

const sendOn = async (driver: TestDriver, worktree: string, line: number, body: string) => {
  await driver.app.run([
    "comment",
    "send",
    "--worktree",
    worktree,
    "--file",
    "src/api.ts",
    "--start",
    String(line),
    "--end",
    String(line),
    "--body",
    body,
  ])
  const listed = listedIn((await driver.app.run(["comment", "list", "--worktree", worktree])).envelope)
  return listed.find((comment) => comment.body === body)?.id ?? ""
}

const answerOn = (driver: TestDriver, worktree: string, id: string) =>
  driver.app.run(["comment", "answer", "--worktree", worktree, "--id", id, "--body", "done"])

describe("when a second client asks for the pull request behind a branch", () => {
  test("then pull show names its address and whose pull it is", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })
    await driver.app.setPullRequests([{ branch: branch.name, state: "open", author: "someone-else" }])

    // ACT
    const result = await driver.app.run(["pull", "show", "--worktree", branch.worktree])

    // ASSERT
    expect(result.code).toBe(0)
    expect((result.envelope as { pull: unknown }).pull).toMatchObject({
      branch: branch.name,
      url: "https://forge.test/someone/their-repo/pull/1",
      state: "open",
      author: "someone-else",
      theirs: true,
    })
  })

  test("then pull show refuses a branch with no pull request", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })
    await driver.app.setPullRequests([])

    // ACT
    const result = await driver.app.run(["pull", "show", "--worktree", branch.worktree])

    // ASSERT
    expect(result.code).not.toBe(0)
    expect(result.stderr).toContain("NoPull")
  })
})

describe("when a second client offers bases to compare against", () => {
  test("then base list offers the stacked parent and never the branch itself", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const parent = await driver.branch.create({ name: "add-a-third-line" })
    await driver.branch.commitAll(parent, "add a third line")
    const child = await driver.branch.stackOn(parent, {
      name: "add-a-fourth-line",
      files: [{ path: "src/four.ts", before: [], after: ["export const four = 4"] }],
    })

    // ACT
    const result = await driver.app.run(["base", "list", "--worktree", child.worktree])

    // ASSERT
    const refs = (result.envelope as { bases: ReadonlyArray<{ ref: string }> }).bases.map((one) => one.ref)
    expect(refs).toContain(parent.name)
    expect(refs).not.toContain(child.name)
  })
})

describe("when a second client searches a branch", () => {
  test("then branch search finds the line in the changed file", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })

    // ACT
    const result = await driver.app.run(["branch", "search", "--worktree", branch.worktree, "--term", "third"])

    // ASSERT
    expect(result.code).toBe(0)
    const matches = (result.envelope as { matches: ReadonlyArray<{ path: string; line: number }> }).matches
    expect(matches).toContainEqual(expect.objectContaining({ path: "src/api.ts", line: 4 }))
  })
})

describe("when a second client searches only the files a branch changes", () => {
  test("then branch search with --changed leaves out the files the branch never touched", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const untouched = ["export const third = 3"]
    const branch = await driver.branch.create({
      name: "add-a-third-line",
      files: [{}, { path: "src/untouched.ts", before: untouched, after: untouched }],
    })

    // ACT
    const result = await driver.app.run([
      "branch",
      "search",
      "--worktree",
      branch.worktree,
      "--term",
      "third",
      "--changed",
    ])

    // ASSERT
    expect(result.code).toBe(0)
    const matches = (result.envelope as { matches: ReadonlyArray<{ path: string }> }).matches
    expect(matches.map((match) => match.path)).toEqual(["src/api.ts", "src/api.ts"])
  })
})

describe("when a second client asks the agent for a reading order", () => {
  test("then layers ask files a request the agent takes", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })

    // ACT
    const asked = await driver.app.run(["layers", "ask", "--worktree", branch.worktree])

    // ASSERT
    expect(asked.code).toBe(0)
    const taken = await driver.app.run(["comment", "take", "--worktree", branch.worktree])
    const bodies = (taken.envelope as { comments: ReadonlyArray<{ body: string }> }).comments.map((one) => one.body)
    expect(bodies.some((body) => body.includes("adiff layers set"))).toBe(true)
  })
})

describe("when a second client reads an answer", () => {
  test("then comment read leaves no answer on the thread unread", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })
    const id = await sendOn(driver, branch.worktree, 4, "why three")
    await answerOn(driver, branch.worktree, id)

    // ACT
    await driver.app.run(["comment", "read", "--worktree", branch.worktree, "--id", id])

    // ASSERT
    const listed = listedIn((await driver.app.run(["comment", "list", "--worktree", branch.worktree])).envelope)
    expect(listed.map((comment) => comment.unread)).toEqual([0])
  })
})

describe("when a second client settles every answer already read", () => {
  test("then comment resolve --read settles the read one and leaves the unread one open", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })
    const read = await sendOn(driver, branch.worktree, 4, "why three")
    const unread = await sendOn(driver, branch.worktree, 1, "why a function")
    await answerOn(driver, branch.worktree, read)
    await answerOn(driver, branch.worktree, unread)
    await driver.app.run(["comment", "read", "--worktree", branch.worktree, "--id", read])

    // ACT
    const result = await driver.app.run(["comment", "resolve", "--worktree", branch.worktree, "--read"])

    // ASSERT
    expect(result.code).toBe(0)
    const listed = listedIn((await driver.app.run(["comment", "list", "--worktree", branch.worktree])).envelope)
    expect(listed.find((comment) => comment.id === read)?.settled).toBe(true)
    expect(listed.find((comment) => comment.id === unread)?.settled).toBe(false)
  })
})

type ShownLayer = {
  readonly title: string
  readonly read: ReadonlyArray<string>
  readonly done: boolean
  readonly unclaimed: boolean
}

type Shown = { readonly layers: { readonly layers: ReadonlyArray<ShownLayer> } }

const readByLayer = async (driver: TestDriver, worktree: string) => {
  const shown = (await driver.app.runLayersShow(worktree)).envelope as Shown
  return Object.fromEntries(shown.layers.layers.map((layer) => [layer.title, layer.read]))
}

const shownBy = async <A>(driver: TestDriver, worktree: string, pick: (layer: ShownLayer) => A) => {
  const shown = (await driver.app.runLayersShow(worktree)).envelope as Shown
  return Object.fromEntries(shown.layers.layers.map((layer) => [layer.title, pick(layer)]))
}

describe("when a second client reads a branch layer by layer", () => {
  test("then layers show names the files already read in each layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })
    await driver.app.runLayersSet(branch.worktree, {
      layers: [{ title: "The third line", spans: [{ path: "src/api.ts", start: 1, end: 6 }] }],
    })
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", "src/api.ts"])

    // ACT
    const read = await readByLayer(driver, branch.worktree)

    // ASSERT
    expect(read["The third line"]).toEqual(["src/api.ts"])
  })

  test("then file review --layer marks a file two layers share read in that layer only", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })
    await driver.app.runLayersSet(branch.worktree, {
      layers: [
        { title: "The new constant", spans: [{ path: "src/api.ts", start: 4, end: 4 }] },
        { title: "The new sum", spans: [{ path: "src/api.ts", start: 5, end: 5 }] },
      ],
    })

    // ACT
    const result = await driver.app.run([
      "file",
      "review",
      "--worktree",
      branch.worktree,
      "--file",
      "src/api.ts",
      "--layer",
      "1",
    ])

    // ASSERT
    expect(result.code).toBe(0)
    const read = await readByLayer(driver, branch.worktree)
    expect(read["The new constant"]).toEqual(["src/api.ts"])
    expect(read["The new sum"]).toEqual([])
  })

  test("then layers show calls a layer done once every file in that layer is read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })
    await driver.app.runLayersSet(branch.worktree, {
      layers: [
        { title: "The new constant", spans: [{ path: "src/api.ts", start: 4, end: 4 }] },
        { title: "The new sum", spans: [{ path: "src/api.ts", start: 5, end: 5 }] },
      ],
    })

    // ACT
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", "src/api.ts", "--layer", "1"])

    // ASSERT
    const done = await shownBy(driver, branch.worktree, (layer) => layer.done)
    expect(done["The new constant"]).toBe(true)
    expect(done["The new sum"]).toBe(false)
  })

  test("then layers show marks only the not-in-any-layer layer as unclaimed", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })

    // ACT
    await driver.app.runLayersSet(branch.worktree, {
      layers: [{ title: "The new constant", spans: [{ path: "src/api.ts", start: 4, end: 4 }] }],
    })

    // ASSERT
    const unclaimed = await shownBy(driver, branch.worktree, (layer) => layer.unclaimed)
    expect(unclaimed).toEqual({ "The new constant": false, "not in any layer": true })
  })
})

const takenIn = (envelope: unknown) =>
  (envelope as { comments: ReadonlyArray<{ taken: boolean }> }).comments.map((one) => one.taken)

describe("when a second client shows whether the agent has picked a comment up", () => {
  test("then comment list says a comment is taken once the agent collects it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ name: "add-a-third-line" })
    await sendOn(driver, branch.worktree, 4, "why three")
    const before = (await driver.app.run(["comment", "list", "--worktree", branch.worktree])).envelope

    // ACT
    await driver.app.run(["comment", "take", "--worktree", branch.worktree])

    // ASSERT
    const after = (await driver.app.run(["comment", "list", "--worktree", branch.worktree])).envelope
    expect(takenIn(before)).toEqual([false])
    expect(takenIn(after)).toEqual([true])
  })
})

describe("when the page writes on somebody else's pull request", () => {
  test("then the agent takes a private question and only the agent's draft is unread", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree } = await driver.branch.create()
    const line = ["--worktree", worktree, "--file", "src/api.ts", "--from", "new:4", "--body"]

    // ACT
    await driver.app.run(["comment", "send", "--theirs", ...line, "Why three?"])
    await driver.app.run(["draft", "add", "--reviewer", ...line, "Please explain three"])
    await driver.app.run(["draft", "add", ...line, "Consider a constant"])
    const taken = await driver.app.runTake(worktree)
    const held = await driver.app.run(["draft", "list", "--worktree", worktree])

    // ASSERT
    expect(taken.envelope).toMatchObject({ comments: [{ body: "Why three?", theirs: true }] })
    expect(held.envelope).toMatchObject({
      drafts: [
        { body: "Please explain three", wroteBy: "reviewer", unread: false },
        { body: "Consider a constant", wroteBy: "agent", unread: true },
      ],
    })
  })
})
