import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { type QuietRow, SPLIT, SPLIT_AFTER, SPLIT_BEFORE, type Shown, TALL, after, layersOf, oneFile, splitLayers, twoLayers } from "./fixture.ts"

describe("when a file read in its first layer only changes in the second layer's lines", () => {
  test("then layers show keeps the file read in the first layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL, "--layer", "1"])

    // ACT
    await driver.branch.setFile(branch, TALL, after.map((line, at) => (at === 10 ? "const added1 = 'again'" : line)))

    // ASSERT
    const [first, second] = await layersOf(driver, branch.worktree)
    expect(first).toMatchObject({ done: true, parts: [{ path: TALL, read: true }] })
    expect(second).toMatchObject({ done: false, parts: [{ path: TALL, read: false }] })
  })

  test("then marking the second layer read afterwards makes review progress count the file read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL, "--layer", "1"])
    await driver.branch.setFile(branch, TALL, after.map((line, at) => (at === 10 ? "const added1 = 'again'" : line)))

    // ACT
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL, "--layer", "2"])

    // ASSERT
    const progress = await driver.app.run(["review", "progress", "--worktree", branch.worktree])
    expect((progress.envelope as { reviewed: ReadonlyArray<string> }).reviewed).toEqual([TALL])
  })
})

describe("when a layer kept read through a change in another layer is marked again", () => {
  test("then layers show takes the first layer of a file read one layer at a time back out", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL, "--layer", "1"])
    await driver.branch.setFile(branch, TALL, after.map((line, at) => (at === 10 ? "const added1 = 'again'" : line)))

    // ACT
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL, "--layer", "1"])

    // ASSERT
    const [first] = await layersOf(driver, branch.worktree)
    expect(first).toMatchObject({ done: false, parts: [{ path: TALL, read: false }] })
  })

  test("then layers show takes the first layer of a file read whole back out", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL])
    await driver.branch.setFile(branch, TALL, after.map((line, at) => (at === 10 ? "const added1 = 'again'" : line)))

    // ACT
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL, "--layer", "1"])

    // ASSERT
    const [first] = await layersOf(driver, branch.worktree)
    expect(first).toMatchObject({ done: false, parts: [{ path: TALL, read: false }] })
  })
})

describe("when a second client holds a draft on a removed row and the added row below it", () => {
  test("then draft add --from --to holds the draft on the new side, as the terminal would", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)

    // ACT
    const held = await driver.app.run([
      "draft",
      "add",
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
    expect((held.envelope as { draft: unknown }).draft).toMatchObject({ side: "new", start: 3, end: 3 })
  })
})

describe("when a second client reads a file's change since review on a branch with layers", () => {
  test("then patch since tags each row on the file now with the layer that holds it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, twoLayers)
    await driver.app.run(["file", "review", "--worktree", branch.worktree, "--file", TALL])
    await driver.branch.setFile(branch, TALL, after.map((line, at) => (at === 10 ? "const added1 = 'again'" : line)))

    // ACT
    const since = await driver.app.run(["patch", "since", "--worktree", branch.worktree, "--file", TALL, "--context", "0"])

    // ASSERT
    const rows = (since.envelope as { file: Shown["files"][number] }).file.hunks.flatMap((hunk) => hunk.rows)
    expect(rows.find((row) => row.kind === "added")).toMatchObject({ new: 11, layers: [2] })
    expect(rows.find((row) => row.kind === "removed")).toMatchObject({ layers: [2] })
  })
})

describe("when two layers split one hunk into a short run and a long one", () => {
  test("then patch show names the layers that keep each changed row in place", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ files: [{ path: SPLIT, before: SPLIT_BEFORE, after: SPLIT_AFTER }] })
    await driver.app.runLayersSet(branch.worktree, splitLayers)

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", branch.worktree, "--context", "0"])

    // ASSERT
    const rows = (shown.envelope as { patch: { files: ReadonlyArray<{ hunks: ReadonlyArray<{ rows: ReadonlyArray<QuietRow> }> }> } })
      .patch.files[0]?.hunks.flatMap((hunk) => hunk.rows) ?? []
    const quiet = rows.map((row) => ({ at: row.new, quietIn: row.quietIn ?? [] }))
    expect(quiet).toEqual([
      { at: 6, quietIn: [2] },
      { at: 7, quietIn: [1] },
      { at: 8, quietIn: [2] },
      ...Array.from({ length: 8 }, (_, at) => ({ at: 9 + at, quietIn: [] })),
    ])
  })
})
