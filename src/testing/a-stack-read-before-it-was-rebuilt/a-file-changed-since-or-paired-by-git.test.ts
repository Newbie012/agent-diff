import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import {
  COMMENTED,
  MODEL_FILE,
  RENAMED_MODEL_FILE,
  TESTS,
  WIDE,
  commentedThenMoved,
  diffOf,
  layerOf,
  listedIn,
  markRead,
  pairedByGit,
  partlyReadTests,
  railRows,
  readThenMoved,
  readTestsBesideTheirTwin,
  readThenRenamed,
  sinceIn,
  stackOf,
  stacked,
} from "./fixture.ts"

describe("when layers show answers a sublayer whose rebuild left a test file partly read", () => {
  test("then layers show names the lines of the test the reviewer read, and none of the renamed test", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await partlyReadTests(driver)

    // ACT
    const layer = await layerOf(driver, stack, "1")

    // ASSERT
    expect(layer?.partly).toEqual([{ path: TESTS, read: 1, total: 2, lines: { new: [1, 2, 3], old: [] } }])
  })
})

describe("when the agent rebuilds a stack moving an import and renaming a name in a test file the reviewer read", () => {
  test("then layers show lists the test file since review with one place of imports and the rename", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const { stack, reviewed } = await readThenRenamed(driver)

    // ASSERT
    expect(await sinceIn(driver, stack)).toEqual([
      expect.objectContaining({
        path: TESTS,
        reviewed: expect.stringMatching(new RegExp(`^${reviewed}`)),
        kept: true,
        changes: { imports: 1, renamed: [{ from: "invite", to: "invitation" }], other: 0 },
      }),
    ])
  })

  test("then patch since answers the test file's diff from the version the reviewer read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { stack } = await readThenRenamed(driver)

    // ACT
    const shown = await driver.app.run(["patch", "since", "--worktree", stack.worktree, "--file", TESTS, "--layer", "1"])

    // ASSERT
    const file = (shown.envelope as { file: { hunks: ReadonlyArray<{ rows: ReadonlyArray<{ kind: string; text: string }> }> } })
      .file
    const changed = file.hunks.flatMap((hunk) => hunk.rows).filter((row) => row.kind !== "context")
    expect(changed.map((row) => `${row.kind} ${row.text}`)).toEqual([
      'removed import { invite } from "./invite"',
      'added import { invite } from "./common/invite"',
      'removed   expect(invite("A@b.c").email).toBe("A@b.c")',
      'added   expect(invitation("A@b.c").email).toBe("A@b.c")',
    ])
  })

  test("then the terminal's layers rail says imports, renamed beside the test file", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await readThenRenamed(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const rail = railRows(await driver.screen.getFrame())
    expect(rail.find((row) => row.includes("invite.test.ts"))).toContain("invite.test.ts imports, renamed")
  })
})

describe("when the reviewer reads a test file in a sublayer whose model file, never read, opens with the same block", () => {
  test("then layers show lists the model file as partly read, with no version read from the test file", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await readTestsBesideTheirTwin(driver)

    // ASSERT
    expect((await layerOf(driver, stack, "1"))?.partly).toEqual([expect.objectContaining({ path: MODEL_FILE, read: 1, total: 3 })])
    expect(await sinceIn(driver, stack)).toEqual([])
  })
})

describe("when the agent rebuilds a stack so git pairs a file the reviewer read with a file the same sublayer removes", () => {
  test("then layers show lists the file read in the sublayer that now adds it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, MODEL_FILE)

    // ACT
    const again = await driver.branch.rebuildStack(stack, pairedByGit())
    await driver.app.runLayersSet(again.worktree, stackOf(again))

    // ASSERT
    expect((await layerOf(driver, again, "2"))?.read).toContain(MODEL_FILE)
  })
})

describe("when the agent rebuilds a stack moving a file the reviewer read to a new path and renaming a name in each of its blocks", () => {
  test("then layers show lists the moved file since review from the version read under its old path", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const { stack, reviewed } = await readThenMoved(driver)

    // ASSERT
    expect(await sinceIn(driver, stack)).toEqual([
      expect.objectContaining({
        path: RENAMED_MODEL_FILE,
        reviewed: expect.stringMatching(new RegExp(`^${reviewed}`)),
        kept: true,
        changes: {
          imports: 0,
          renamed: expect.arrayContaining([
            { from: "Invitation", to: "TeamInvitation" },
            { from: "invite", to: "invitation" },
          ]),
          other: 0,
        },
      }),
    ])
  })
})

describe("when the agent rebuilds a stack moving a file the reviewer commented on in a sublayer to a new path", () => {
  test("then comment list places the thread on the moved file, on the lines it was written on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await commentedThenMoved(driver)

    // ASSERT
    expect(await listedIn(driver, stack)).toEqual([
      expect.objectContaining({
        file: MODEL_FILE,
        layerFile: RENAMED_MODEL_FILE,
        layerLines: { side: "new", start: 3, end: 3 },
      }),
    ])
  })

  test("then the terminal shows the thread in the moved file's diff in that sublayer, under the line it was written on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await commentedThenMoved(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const diff = diffOf(await driver.screen.getFrame())
    expect(diff).toContain(COMMENTED)
    expect(diff.indexOf(COMMENTED)).toBeGreaterThan(diff.indexOf("readonly team: string"))
  })

  test("then layers show counts the open thread on the moved file's part of that sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await commentedThenMoved(driver)

    // ASSERT
    const parts = (await layerOf(driver, stack, "1"))?.parts ?? []
    expect(parts.map(({ path, open }) => ({ path, open }))).toContainEqual({ path: RENAMED_MODEL_FILE, open: 1 })
  })
})
