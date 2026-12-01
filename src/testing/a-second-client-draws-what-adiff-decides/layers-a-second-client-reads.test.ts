import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { type Layer, type Shown, TALL, after, commentOn, commentsOf, layersOf, oneFile, twoLayers } from "./fixture.ts"

describe("when two layers split one file and a comment sits in the second", () => {
  test("then comment list names the second layer as the comment's layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)

    // ACT
    const sent = await commentOn(driver, branch.worktree, 11, "two at once")

    // ASSERT
    expect(sent.layers).toEqual([2])
  })

  test("then layers show counts the comment open in the second layer's part only", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)

    // ACT
    await commentOn(driver, branch.worktree, 11, "two at once")

    // ASSERT
    const [first, second] = await layersOf(driver, branch.worktree)
    expect(first).toMatchObject({ open: 0, parts: [{ path: TALL, added: 1, removed: 1, open: 0 }] })
    expect(second).toMatchObject({
      open: 1,
      stand: "filed",
      parts: [{ path: TALL, added: 2, removed: 2, open: 1, stand: "filed" }],
    })
  })
})

describe("when a second client marks a shared file read in its first layer", () => {
  test("then file review answers with the first layer done and the second not", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)

    // ACT
    const marked = await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL, "--layer", "1"])

    // ASSERT
    const told = (marked.envelope as { layers: { layers: ReadonlyArray<Layer> } }).layers.layers
    expect(told.map((layer) => layer.done)).toEqual([true, false])
    expect(told.map((layer) => layer.parts[0]?.read)).toEqual([true, false])
  })
})

describe("when a second client reads the diff of a branch with layers", () => {
  test("then patch show tags each changed row with the layer that holds it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", branch.worktree, "--context", "0"])

    // ASSERT
    const rows = (shown.envelope as { patch: Shown }).patch.files[0]?.hunks.flatMap((hunk) => hunk.rows) ?? []
    const tagged = rows.map((row) => ({ kind: row.kind, at: row.new ?? row.old, layers: row.layers }))
    expect(tagged).toEqual([
      { kind: "removed", at: 3, layers: [1] },
      { kind: "added", at: 3, layers: [1] },
      { kind: "added", at: 11, layers: [2] },
      { kind: "added", at: 12, layers: [2] },
      { kind: "removed", at: 18, layers: [2] },
      { kind: "removed", at: 19, layers: [2] },
    ])
  })
})

describe("when a branch changes files in folders and at its root", () => {
  test("then patch show lists the files in the terminal's tree order, folders first", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({
      files: [
        { path: "README.md", before: ["# a"], after: ["# b"] },
        { path: "src/b.ts", before: ["const b = 1"], after: ["const b = 2"] },
        { path: "src/zeta/a.ts", before: ["const a = 1"], after: ["const a = 2"] },
      ],
    })

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", branch.worktree])

    // ASSERT
    expect((shown.envelope as { patch: Shown }).patch.order).toEqual(["src/zeta/a.ts", "src/b.ts", "README.md"])
  })
})

describe("when a file read in both layers changes in the second layer's lines", () => {
  test("then review progress names only the second layer as changed since review", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL])

    // ACT
    await driver.branch.setFile(branch, TALL, after.map((line, at) => (at === 10 ? "const added1 = 'again'" : line)))

    // ASSERT
    const progress = await driver.app.run(["review", "progress", "--worktree", branch.worktree])
    const since = (progress.envelope as { since: ReadonlyArray<{ path: string; layers: ReadonlyArray<number> }> }).since
    expect(since).toMatchObject([{ path: TALL, layers: [2] }])
  })
})

describe("when a second client sends a comment on a removed row and the added row below it", () => {
  test("then comment send --from --to files the comment on the new side, as the terminal would", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)

    // ACT
    const sent = await driver.app.run([
      "comment",
      "send",
      "--worktree",
      branch.worktree,
      "--file",
      TALL,
      "--from",
      "old:3",
      "--to",
      "new:3",
      "--body",
      "renamed",
    ])

    // ASSERT
    expect(sent.code).toBe(0)
    expect((await commentsOf(driver, branch.worktree))[0]).toMatchObject({ side: "new", start: 3, end: 3 })
  })
})

describe("when a file read whole changes only in the second layer's lines", () => {
  test("then layers show keeps the file read in the first layer and unread in the second", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL])

    // ACT
    await driver.branch.setFile(branch, TALL, after.map((line, at) => (at === 10 ? "const added1 = 'again'" : line)))

    // ASSERT
    const [first, second] = await layersOf(driver, branch.worktree)
    expect(first).toMatchObject({ done: true, parts: [{ path: TALL, read: true }] })
    expect(second).toMatchObject({ done: false, parts: [{ path: TALL, read: false }] })
  })
})
