import type { CreatedStack, LayersInput, StackedCommit, TestDriver } from "../index.ts"

export const MODEL = ["export type Invitation = {", "  readonly email: string", "}"]

export const FIRST_TESTS = ['test("invites by email", () => {', '  expect(invite("a@b.c").email).toBe("a@b.c")', "})"]

export const SECOND_TESTS = [
  'test("invites by email", () => {',
  '  expect(invite("a@b.c").email).toBe("a@b.c")',
  "})",
  "",
  'test("keeps the email as typed", () => {',
  '  expect(invite("A@b.c").email).toBe("A@b.c")',
  "})",
]

export const THIRD_TESTS = [
  'test("invites by email", () => {',
  '  expect(invite("a@b.c").email).toBe("a@b.c")',
  "})",
  "",
  'test("should keep the email as typed", () => {',
  '  expect(invite("A@b.c").email).toBe("A@b.c")',
  "})",
]

export const MAIL = ["export const send = (invitation: Invitation) =>", "  mailer.deliver(invitation.email)"]

export const MODEL_BRANCH = "invitations-model"

export const TOP_BRANCH = "team-invitations"

export const MODEL_FILE = "src/invite.ts"

export const TESTS = "tests/invite.test.ts"

export const MAIL_FILE = "src/mail.ts"

export const NOTES_FILE = "docs/invitations.md"

export const MODEL_TITLE = "Invitation model"

export const MAIL_TITLE = "Send the email"

export const twoPullRequests = (tests: ReadonlyArray<string> = FIRST_TESTS): ReadonlyArray<StackedCommit> => [
  {
    message: MODEL_TITLE,
    branch: MODEL_BRANCH,
    files: [
      { path: MODEL_FILE, lines: MODEL },
      { path: TESTS, lines: tests },
    ],
  },
  { message: MAIL_TITLE, files: [{ path: MAIL_FILE, lines: MAIL }] },
]

export type Group = { readonly title: string; readonly note?: string; readonly match: string }

export const chainOf = (groups: ReadonlyArray<Group> = []): LayersInput => ({
  summary: "Team invitations as a chain of two branches.",
  chain: {
    ...(groups.length === 0 ? {} : { groups }),
    branches: [
      { branch: MODEL_BRANCH, title: MODEL_TITLE },
      { branch: TOP_BRANCH, title: MAIL_TITLE },
    ],
  },
})

export const chained = async (driver: TestDriver, groups: ReadonlyArray<Group> = []): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack({ name: TOP_BRANCH, commits: twoPullRequests() })
  await driver.app.runLayersSet(stack.worktree, chainOf(groups))
  return stack
}

export type Since = { readonly path: string; readonly reviewed: string }

export type GroupShown = { readonly title: string; readonly files: ReadonlyArray<string> }

export type Layer = {
  readonly address: string
  readonly key?: string
  readonly files: ReadonlyArray<string>
  readonly read?: ReadonlyArray<string>
  readonly since?: ReadonlyArray<Since>
  readonly open?: number
  readonly groups?: ReadonlyArray<GroupShown>
}

export type Shown = {
  readonly source?: string
  readonly stale: boolean
  readonly moved: ReadonlyArray<unknown>
  readonly behind?: ReadonlyArray<{ readonly address: string; readonly ref: string; readonly parent: string }>
  readonly layers: ReadonlyArray<Layer>
}

export const shownOf = async (driver: TestDriver, stack: CreatedStack): Promise<Shown> =>
  ((await driver.app.runLayersShow(stack.worktree)).envelope as { layers: Shown }).layers

export const layerOf = async (driver: TestDriver, stack: CreatedStack, address: string): Promise<Layer | undefined> =>
  (await shownOf(driver, stack)).layers.find((layer) => layer.address === address)

export const markRead = (driver: TestDriver, stack: CreatedStack, file: string, layer: string) =>
  driver.app.run(["file", "review", "--worktree", stack.worktree, "--file", file, "--layer", layer])

export const markEverything = async (driver: TestDriver, stack: CreatedStack) => {
  await markRead(driver, stack, MODEL_FILE, "1")
  await markRead(driver, stack, TESTS, "1")
  await markRead(driver, stack, MAIL_FILE, "2")
}

export const blobIn = async (driver: TestDriver, stack: CreatedStack, file: string, layer: string): Promise<string> => {
  const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", layer])
  const files = (shown.envelope as { patch: { files: ReadonlyArray<{ path: string; blob: string }> } }).patch.files
  return files.find((one) => one.path === file)?.blob ?? ""
}

export const changeTests = (driver: TestDriver, stack: CreatedStack, tests: ReadonlyArray<string>) =>
  driver.branch.mergeUp(stack, {
    branch: MODEL_BRANCH,
    files: [{ path: TESTS, lines: tests }],
    message: "Change the invitation tests",
    above: [TOP_BRANCH],
  })

export const changeTestsBelowOnly = (driver: TestDriver, stack: CreatedStack, tests: ReadonlyArray<string>) =>
  driver.branch.mergeUp(stack, {
    branch: MODEL_BRANCH,
    files: [{ path: TESTS, lines: tests }],
    message: "Change the invitation tests",
    above: [],
  })

export type Changed = { readonly kind: string; readonly text: string }

export const changedSince = async (driver: TestDriver, stack: CreatedStack, file: string, layer: string) => {
  const shown = await driver.app.run(["patch", "since", "--worktree", stack.worktree, "--file", file, "--layer", layer])
  const hunks = (shown.envelope as { file: { hunks: ReadonlyArray<{ rows: ReadonlyArray<Changed> }> } }).file.hunks
  return hunks
    .flatMap((hunk) => hunk.rows)
    .filter((row) => row.kind !== "context")
    .map((row) => `${row.kind} ${row.text}`)
}

export type Listed = {
  readonly body: string
  readonly layerKey?: string
  readonly layerAddress?: string
  readonly layerOutdated?: boolean
  readonly layerLines?: { readonly side: string; readonly start: number; readonly end: number }
}

export const listedOf = async (driver: TestDriver, stack: CreatedStack): Promise<ReadonlyArray<Listed>> =>
  ((await driver.app.run(["comment", "list", "--worktree", stack.worktree])).envelope as { comments: ReadonlyArray<Listed> })
    .comments

export const GROUPS: ReadonlyArray<Group> = [
  { title: "What it must do", note: "The specs: read these first.", match: "\\.test\\.ts$" },
  { title: "The logic", match: "^src/" },
]
