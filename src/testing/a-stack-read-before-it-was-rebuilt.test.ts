import { describe, expect, test } from "@effect/vitest"
import { syntaxTheme } from "../tui/index.ts"
import { TestDriver } from "./index.ts"
import type { CreatedStack, LayersInput, StackedCommit } from "./index.ts"

const MODEL = [
  "export type Invitation = {",
  "  readonly email: string",
  "}",
  "",
  "export const invite = (email: string): Invitation => ({ email })",
]
const FIRST_TEST = ['test("invites by email", () => {', '  expect(invite("a@b.c").email).toBe("a@b.c")', "})"]
const SECOND_TEST = ['test("keeps the email as typed", () => {', '  expect(invite("A@b.c").email).toBe("A@b.c")', "})"]
const RENAMED_SECOND_TEST = [
  'test("should keep the email as typed", () => {',
  '  expect(invite("A@b.c").email).toBe("A@b.c")',
  "})",
]
const MAIL = ["export const send = (invitation: Invitation) =>", "  mailer.deliver(invitation.email)"]

const MODEL_BRANCH = "invitations-model"
const TESTS = "src/invite.test.ts"
const MODEL_FILE = "src/invite.ts"
const MOVED_MODEL_FILE = "src/common/invite.ts"

const tests = (second: ReadonlyArray<string>) => [...FIRST_TEST, "", ...second]

const pullRequests = (model: string, second: ReadonlyArray<string>): ReadonlyArray<StackedCommit> => [
  {
    message: "Invitation model",
    branch: MODEL_BRANCH,
    files: [
      { path: model, lines: MODEL },
      { path: TESTS, lines: tests(second) },
    ],
  },
  { message: "Send the email", files: [{ path: "src/mail.ts", lines: MAIL }] },
]

const stackOf = (stack: CreatedStack): LayersInput => ({
  summary: "Team invitations as two pull requests.",
  layers: [
    { title: "Invitation model", ref: MODEL_BRANCH },
    { title: "Send the email", ref: stack.name },
  ],
})

type Partly = {
  readonly path: string
  readonly read: number
  readonly total: number
  readonly lines?: { readonly new: ReadonlyArray<number>; readonly old: ReadonlyArray<number> }
}

type Layer = {
  readonly address: string
  readonly read?: ReadonlyArray<string>
  readonly partly?: ReadonlyArray<Partly>
}

type Shown = { readonly patch: { readonly files: ReadonlyArray<{ readonly path: string; readonly blob: string }> } }

const layerOf = async (driver: TestDriver, stack: CreatedStack, address: string): Promise<Layer | undefined> => {
  const shown = (await driver.app.runLayersShow(stack.worktree)).envelope as {
    layers: { layers: ReadonlyArray<Layer> }
  }
  return shown.layers.layers.find((layer) => layer.address === address)
}

const stacked = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack({
    name: "team-invitations",
    commits: pullRequests(MODEL_FILE, SECOND_TEST),
  })
  await driver.app.runLayersSet(stack.worktree, stackOf(stack))
  return stack
}

const markRead = (driver: TestDriver, stack: CreatedStack, file: string) =>
  driver.app.run(["file", "review", "--worktree", stack.worktree, "--file", file, "--layer", "1"])

const rebuilt = async (
  driver: TestDriver,
  stack: CreatedStack,
  model: string,
  second: ReadonlyArray<string>,
): Promise<CreatedStack> => {
  const again = await driver.branch.rebuildStack(stack, pullRequests(model, second))
  await driver.app.runLayersSet(again.worktree, stackOf(again))
  return again
}

const blobIn = async (driver: TestDriver, stack: CreatedStack, file: string): Promise<string> => {
  const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1"])
  return (shown.envelope as Shown).patch.files.find((one) => one.path === file)?.blob ?? ""
}

const markedByAnOlderAdiff = (file: string, blob: string): string =>
  JSON.stringify({ rangeMarks: { [`${MODEL_BRANCH}:${file}`]: blob } })

describe("when the agent rebuilds a stack and moves a file the reviewer read to another folder", () => {
  test("then layers show lists the moved file read in its sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, MODEL_FILE)

    // ACT
    const again = await rebuilt(driver, stack, MOVED_MODEL_FILE, SECOND_TEST)

    // ASSERT
    expect((await layerOf(driver, again, "1"))?.read).toEqual([MOVED_MODEL_FILE])
  })
})

describe("when the agent rebuilds a stack and renames one of the two tests in a file the reviewer read", () => {
  test("then layers show lists the test file as partly read, one block of two", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, TESTS)

    // ACT
    const again = await rebuilt(driver, stack, MODEL_FILE, RENAMED_SECOND_TEST)

    // ASSERT
    const layer = await layerOf(driver, again, "1")
    expect(layer?.read).toEqual([])
    expect(layer?.partly).toMatchObject([{ path: TESTS, read: 1, total: 2 }])
  })
})

describe("when the reviewer marks a test file the rebuilt stack left partly read", () => {
  test("then layers show lists the test file read and no longer partly read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, TESTS)
    const again = await rebuilt(driver, stack, MODEL_FILE, RENAMED_SECOND_TEST)

    // ACT
    await markRead(driver, again, TESTS)

    // ASSERT
    const layer = await layerOf(driver, again, "1")
    expect(layer?.read).toEqual([TESTS])
    expect(layer?.partly).toEqual([])
  })
})

describe("when the reviewer unmarks a moved file the rebuilt stack reads as read by its blocks", () => {
  test("then layers show lists the moved file unread", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, MODEL_FILE)
    const again = await rebuilt(driver, stack, MOVED_MODEL_FILE, SECOND_TEST)

    // ACT
    await markRead(driver, again, MOVED_MODEL_FILE)

    // ASSERT
    const layer = await layerOf(driver, again, "1")
    expect(layer?.read).toEqual([])
    expect(layer?.partly).toEqual([])
  })
})

describe("when a file was marked read in a sublayer by an older adiff and the stack is rebuilt with the file moved", () => {
  test("then layers show lists the moved file read in its sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    const blob = await blobIn(driver, stack, MODEL_FILE)
    await driver.agent.setStoreFile(stack.worktree, "state.json", markedByAnOlderAdiff(MODEL_FILE, blob))

    // ACT
    const again = await rebuilt(driver, stack, MOVED_MODEL_FILE, SECOND_TEST)

    // ASSERT
    expect((await layerOf(driver, again, "1"))?.read).toEqual([MOVED_MODEL_FILE])
  })
})

const WIDE = { width: 180, height: 44, review: true }

const railRows = (frame: string): ReadonlyArray<string> =>
  frame
    .split("\n")
    .slice(1)
    .map((line) => (line.split("│")[1] ?? "").trimEnd())

const partlyReadTests = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await stacked(driver)
  await markRead(driver, stack, TESTS)
  return rebuilt(driver, stack, MODEL_FILE, RENAMED_SECOND_TEST)
}

describe("when the reviewer opens a stack whose rebuild left a test file partly read, in the terminal", () => {
  test("then the layers rail follows the test file's name with its one new block", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await partlyReadTests(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const rail = railRows(await driver.screen.getFrame())
    expect(rail.find((row) => row.includes("invite.test.ts"))).toContain("invite.test.ts 1 new")
  })

  test("then the diff draws the test the reviewer read without the colours of code, and the renamed test in them", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await partlyReadTests(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const strings = (await driver.screen.findForeground(syntaxTheme.string.fg)).join("\n")
    expect(await driver.screen.getFrame()).toContain('test("invites by email", () => {')
    expect(strings).toContain("should keep the email as typed")
    expect(strings).not.toContain("invites by email")
  })
})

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

const IMPORTED_TESTS = ['import { invite } from "./invite"', "", ...FIRST_TEST, "", ...SECOND_TEST]
const MOVED_IMPORT_TESTS = [
  'import { invite } from "./common/invite"',
  "",
  ...FIRST_TEST,
  "",
  SECOND_TEST[0] ?? "",
  '  expect(invitation("A@b.c").email).toBe("A@b.c")',
  SECOND_TEST[2] ?? "",
]

type Since = {
  readonly path: string
  readonly reviewed: string
  readonly kept: boolean
  readonly changes: {
    readonly imports: number
    readonly renamed: ReadonlyArray<{ readonly from: string; readonly to: string }>
    readonly other: number
  }
}

const testsWith = (lines: ReadonlyArray<string>): ReadonlyArray<StackedCommit> => [
  {
    message: "Invitation model",
    branch: MODEL_BRANCH,
    files: [
      { path: MODEL_FILE, lines: MODEL },
      { path: TESTS, lines },
    ],
  },
  { message: "Send the email", files: [{ path: "src/mail.ts", lines: MAIL }] },
]

const readThenRenamed = async (driver: TestDriver): Promise<{ stack: CreatedStack; reviewed: string }> => {
  const stack = await driver.branch.createStack({ name: "team-invitations", commits: testsWith(IMPORTED_TESTS) })
  await driver.app.runLayersSet(stack.worktree, stackOf(stack))
  const reviewed = await blobIn(driver, stack, TESTS)
  await markRead(driver, stack, TESTS)
  const again = await driver.branch.rebuildStack(stack, testsWith(MOVED_IMPORT_TESTS))
  await driver.app.runLayersSet(again.worktree, stackOf(again))
  return { stack: again, reviewed }
}

const sinceIn = async (driver: TestDriver, stack: CreatedStack): Promise<ReadonlyArray<Since>> => {
  const shown = (await driver.app.runLayersShow(stack.worktree)).envelope as {
    layers: { layers: ReadonlyArray<{ readonly address: string; readonly since?: ReadonlyArray<Since> }> }
  }
  return shown.layers.layers.find((layer) => layer.address === "1")?.since ?? []
}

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

const NEARLY_MODEL = [MODEL[0] ?? "", "  readonly email: string | undefined", ...MODEL.slice(2)]

const pairedByGit = (): ReadonlyArray<StackedCommit> => [
  {
    message: "Invitation model",
    branch: MODEL_BRANCH,
    files: [
      { path: "src/legacy-invite.ts", lines: NEARLY_MODEL },
      { path: TESTS, lines: tests(SECOND_TEST) },
    ],
  },
  {
    message: "Send the email",
    files: [
      { path: "src/mail.ts", lines: MAIL },
      { path: MODEL_FILE, lines: MODEL },
    ],
    removes: ["src/legacy-invite.ts"],
  },
]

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

const LEGACY = "src/legacy-invite.ts"

const deletingStack = (): ReadonlyArray<StackedCommit> => [
  {
    message: "Invitation model",
    branch: MODEL_BRANCH,
    files: [
      { path: MODEL_FILE, lines: MODEL },
      { path: LEGACY, lines: NEARLY_MODEL },
    ],
  },
  { message: "Drop the old model", files: [{ path: "src/mail.ts", lines: MAIL }], removes: [LEGACY] },
]

const byCommit = (stack: CreatedStack): LayersInput => ({
  summary: "Team invitations as two pull requests.",
  layers: [
    { title: "Invitation model", ref: stack.commits[0] ?? "" },
    { title: "Drop the old model", ref: stack.commits[1] ?? "" },
  ],
})

const markInSecondAsThePageDoes = async (driver: TestDriver, stack: CreatedStack, file: string) => {
  const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "2"])
  const blob = (shown.envelope as Shown).patch.files.find((one) => one.path === file)?.blob ?? ""
  return driver.app.run(["file", "review", "--worktree", stack.worktree, "--file", file, "--layer", "2", "--blob", blob])
}

describe("when the reviewer marks read on the page a file a sublayer of the stack deletes", () => {
  test("then layers show lists the deleted file read in that sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack({ name: "team-invitations", commits: deletingStack() })
    await driver.app.runLayersSet(stack.worktree, byCommit(stack))

    // ACT
    await markInSecondAsThePageDoes(driver, stack, LEGACY)

    // ASSERT
    expect((await layerOf(driver, stack, "2"))?.read).toContain(LEGACY)
  })
})

describe("when the agent rebuilds a stack whose sublayer deletes a file the reviewer read there on the page", () => {
  test("then layers show lists the deleted file read in the rebuilt sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack({ name: "team-invitations", commits: deletingStack() })
    await driver.app.runLayersSet(stack.worktree, byCommit(stack))
    await markInSecondAsThePageDoes(driver, stack, LEGACY)

    // ACT
    const again = await driver.branch.rebuildStack(stack, deletingStack())
    await driver.app.runLayersSet(again.worktree, byCommit(again))

    // ASSERT
    expect((await layerOf(driver, again, "2"))?.read).toContain(LEGACY)
  })

  test("then a mark an older adiff wrote with no blob for the deleted file reads it in the rebuilt sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack({ name: "team-invitations", commits: deletingStack() })
    await driver.app.runLayersSet(stack.worktree, byCommit(stack))
    const deletedMark = JSON.stringify({ rangeMarks: { [`${stack.commits[1] ?? ""}:${LEGACY}`]: "0000000000" } })
    await driver.agent.setStoreFile(stack.worktree, "state.json", deletedMark)

    // ACT
    const again = await driver.branch.rebuildStack(stack, deletingStack())
    await driver.app.runLayersSet(again.worktree, byCommit(again))

    // ASSERT
    expect((await layerOf(driver, again, "2"))?.read).toContain(LEGACY)
  })
})

describe("when a mark reaches the store after adiff already turned the older marks into lines", () => {
  test("then layers show lists the file that mark covers read once the stack is rebuilt with the file moved", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    const blob = await blobIn(driver, stack, MODEL_FILE)
    const written = JSON.stringify({ rangeMarks: { [`${MODEL_BRANCH}:${MODEL_FILE}`]: blob }, readLines: {} })
    await driver.agent.setStoreFile(stack.worktree, "state.json", written)

    // ACT
    const again = await rebuilt(driver, stack, MOVED_MODEL_FILE, SECOND_TEST)

    // ASSERT
    expect((await layerOf(driver, again, "1"))?.read).toEqual([MOVED_MODEL_FILE])
  })
})

const deletedEarlyInItsSection = (): ReadonlyArray<StackedCommit> => [
  ...deletingStack(),
  { message: "Mail the invitation", files: [{ path: "src/mail.ts", lines: [...MAIL, "export const sent = 1"] }] },
]

const sectionOfTwoCommits = (stack: CreatedStack): LayersInput => ({
  summary: "Team invitations as two pull requests.",
  layers: [
    { title: "Invitation model", ref: stack.commits[0] ?? "" },
    { title: "Drop the old model and mail it", ref: stack.commits[2] ?? "" },
  ],
})

describe("when a mark an older adiff wrote with no blob covers a file deleted by the first of two commits in its sublayer", () => {
  test("then layers show lists the deleted file read in the rebuilt sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack({ name: "team-invitations", commits: deletedEarlyInItsSection() })
    await driver.app.runLayersSet(stack.worktree, sectionOfTwoCommits(stack))
    const deletedMark = JSON.stringify({ rangeMarks: { [`${stack.commits[2] ?? ""}:${LEGACY}`]: "0000000000" } })
    await driver.agent.setStoreFile(stack.worktree, "state.json", deletedMark)

    // ACT
    const again = await driver.branch.rebuildStack(stack, deletedEarlyInItsSection())
    await driver.app.runLayersSet(again.worktree, sectionOfTwoCommits(again))

    // ASSERT
    expect((await layerOf(driver, again, "2"))?.read).toContain(LEGACY)
  })
})
