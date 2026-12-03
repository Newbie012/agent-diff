import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import {
  MAIL_FILE,
  MODEL_BRANCH,
  MODEL_FILE,
  NOTES_FILE,
  SECOND_TESTS,
  TESTS,
  THIRD_TESTS,
  TOP_BRANCH,
  blobIn,
  chained,
  changeTests,
  changeTestsBelowOnly,
  changedSince,
  layerOf,
  markEverything,
  markRead,
  shownOf,
  twoPullRequests,
} from "./fixture.ts"

describe("when the reviewer sets a chain of two branches", () => {
  test("then layers show names the chain as the source and each layer by its branch", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await chained(driver)

    // ASSERT
    const shown = await shownOf(driver, stack)
    expect(shown.source).toBe("chain")
    expect(shown.layers.map((layer) => ({ key: layer.key, files: layer.files }))).toEqual([
      { key: MODEL_BRANCH, files: [MODEL_FILE, TESTS] },
      { key: TOP_BRANCH, files: [MAIL_FILE] },
    ])
  })
})

describe("when a lower branch of a chain changes its test file and is merged up", () => {
  test("then layers show lists the model file still read in the lower branch's layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    await markEverything(driver, stack)

    // ACT
    await changeTests(driver, stack, SECOND_TESTS)

    // ASSERT
    expect((await layerOf(driver, stack, "1"))?.read).toEqual([MODEL_FILE])
  })

  test("then layers show lists the test file as changed since the version the reviewer read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    const reviewed = await blobIn(driver, stack, TESTS, "1")
    await markEverything(driver, stack)

    // ACT
    await changeTests(driver, stack, SECOND_TESTS)

    // ASSERT
    expect((await layerOf(driver, stack, "1"))?.since).toEqual([
      expect.objectContaining({ path: TESTS, reviewed: expect.stringMatching(new RegExp(`^${reviewed.slice(0, 7)}`)) }),
    ])
  })

  test("then layers show lists the upper branch's layer with only its own file, still read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    await markEverything(driver, stack)

    // ACT
    await changeTests(driver, stack, SECOND_TESTS)

    // ASSERT
    const upper = await layerOf(driver, stack, "2")
    expect({ files: upper?.files, read: upper?.read }).toEqual({ files: [MAIL_FILE], read: [MAIL_FILE] })
  })

  test("then layers show reports the chain current, with no layer moved", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)

    // ACT
    await changeTests(driver, stack, SECOND_TESTS)

    // ASSERT
    const shown = await shownOf(driver, stack)
    expect({ stale: shown.stale, moved: shown.moved }).toEqual({ stale: false, moved: [] })
  })

  test("then branch list names the top branch with layers that are not stale", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)

    // ACT
    await changeTests(driver, stack, SECOND_TESTS)

    // ASSERT
    const listed = await driver.app.runBranches(["branch", "stale"])
    const rows = (listed.envelope as { branches: ReadonlyArray<{ branch: string; stale: boolean }> }).branches
    expect(rows.find((row) => row.branch === TOP_BRANCH)?.stale).toBe(false)
  })
})

const readTwice = async (driver: TestDriver) => {
  const stack = await chained(driver)
  await markRead(driver, stack, TESTS, "1")
  await changeTests(driver, stack, SECOND_TESTS)
  const second = await blobIn(driver, stack, TESTS, "1")
  await markRead(driver, stack, TESTS, "1")
  await changeTests(driver, stack, THIRD_TESTS)
  return { stack, second }
}

describe("when the reviewer read a chain's test file, read it again after a change, and the branch changes it once more", () => {
  test("then layers show names the second version as the one the reviewer read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const { stack, second } = await readTwice(driver)

    // ASSERT
    expect((await layerOf(driver, stack, "1"))?.since).toEqual([
      expect.objectContaining({ path: TESTS, reviewed: expect.stringMatching(new RegExp(`^${second.slice(0, 7)}`)) }),
    ])
  })

  test("then patch since shows only the change made after the second read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { stack } = await readTwice(driver)

    // ACT
    const changed = await changedSince(driver, stack, TESTS, "1")

    // ASSERT
    expect(changed).toEqual([
      'removed test("keeps the email as typed", () => {',
      'added test("should keep the email as typed", () => {',
    ])
  })
})

describe("when every branch of a chain is rebuilt with the same code", () => {
  test("then layers show lists every file the reviewer read still read, with nothing changed since", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    await markEverything(driver, stack)

    // ACT
    await driver.branch.rebuildStack(stack, twoPullRequests())

    // ASSERT
    const shown = await shownOf(driver, stack)
    expect(shown.layers.map((layer) => ({ read: layer.read, since: layer.since }))).toEqual([
      { read: [MODEL_FILE, TESTS], since: [] },
      { read: [MAIL_FILE], since: [] },
    ])
  })
})

describe("when a lower branch of a chain is fixed and not merged up yet", () => {
  test("then the upper branch's layer lists only the file its branch adds", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)

    // ACT
    await changeTestsBelowOnly(driver, stack, SECOND_TESTS)

    // ASSERT
    expect((await layerOf(driver, stack, "2"))?.files).toEqual([MAIL_FILE])
  })

  test("then layers show names the upper branch's layer as behind the branch below it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)

    // ACT
    await changeTestsBelowOnly(driver, stack, SECOND_TESTS)

    // ASSERT
    expect((await shownOf(driver, stack)).behind).toEqual([
      expect.objectContaining({ address: "2", ref: TOP_BRANCH, parent: MODEL_BRANCH }),
    ])
  })
})

describe("when a lower branch of a chain is deleted and the top branch commits a new file", () => {
  test("then the top branch's layer lists the new file beside its own", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await chained(driver)
    await driver.branch.deleteBranch(stack, MODEL_BRANCH)

    // ACT
    await driver.branch.setFile(stack, NOTES_FILE, ["Invitations expire after a week."])
    await driver.branch.commitAll(stack, "Note when invitations expire")

    // ASSERT
    expect((await layerOf(driver, stack, "2"))?.files).toEqual([NOTES_FILE, MAIL_FILE])
  })
})

describe("when the reviewer sets a chain naming a branch that does not exist", () => {
  test("then layers set refuses the chain as an unknown ref naming the layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack({ name: TOP_BRANCH, commits: twoPullRequests() })
    const chain = { chain: { base: "master", branches: [{ branch: "no-such-branch", title: "Nothing here" }] } }

    // ACT
    const refused = await driver.app.runLayersSet(stack.worktree, JSON.stringify(chain))

    // ASSERT
    expect((refused.envelope as { error: unknown }).error).toMatchObject({
      type: "UnknownRef",
      reason: expect.stringContaining('layer 1, "Nothing here"'),
    })
  })
})
