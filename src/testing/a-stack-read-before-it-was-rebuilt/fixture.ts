import type { CreatedStack, LayersInput, StackedCommit, TestDriver } from "../index.ts"

export const MODEL = [
  "export type Invitation = {",
  "  readonly email: string",
  "}",
  "",
  "export const invite = (email: string): Invitation => ({ email })",
]

export const FIRST_TEST = ['test("invites by email", () => {', '  expect(invite("a@b.c").email).toBe("a@b.c")', "})"]

export const SECOND_TEST = ['test("keeps the email as typed", () => {', '  expect(invite("A@b.c").email).toBe("A@b.c")', "})"]

export const RENAMED_SECOND_TEST = [
  'test("should keep the email as typed", () => {',
  '  expect(invite("A@b.c").email).toBe("A@b.c")',
  "})",
]

export const MAIL = ["export const send = (invitation: Invitation) =>", "  mailer.deliver(invitation.email)"]

export const MODEL_BRANCH = "invitations-model"

export const TESTS = "src/invite.test.ts"

export const MODEL_FILE = "src/invite.ts"

export const MOVED_MODEL_FILE = "src/common/invite.ts"

export const tests = (second: ReadonlyArray<string>) => [...FIRST_TEST, "", ...second]

export const pullRequests = (model: string, second: ReadonlyArray<string>): ReadonlyArray<StackedCommit> => [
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

export const stackOf = (stack: CreatedStack): LayersInput => ({
  summary: "Team invitations as two pull requests.",
  layers: [
    { title: "Invitation model", ref: MODEL_BRANCH },
    { title: "Send the email", ref: stack.name },
  ],
})

export type Partly = {
  readonly path: string
  readonly read: number
  readonly total: number
  readonly lines?: { readonly new: ReadonlyArray<number>; readonly old: ReadonlyArray<number> }
}

export type Layer = {
  readonly address: string
  readonly parts?: ReadonlyArray<{ readonly path: string; readonly open: number }>
  readonly read?: ReadonlyArray<string>
  readonly partly?: ReadonlyArray<Partly>
}

export type Shown = { readonly patch: { readonly files: ReadonlyArray<{ readonly path: string; readonly blob: string }> } }

export const layerOf = async (driver: TestDriver, stack: CreatedStack, address: string): Promise<Layer | undefined> => {
  const shown = (await driver.app.runLayersShow(stack.worktree)).envelope as {
    layers: { layers: ReadonlyArray<Layer> }
  }
  return shown.layers.layers.find((layer) => layer.address === address)
}

export const stacked = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack({
    name: "team-invitations",
    commits: pullRequests(MODEL_FILE, SECOND_TEST),
  })
  await driver.app.runLayersSet(stack.worktree, stackOf(stack))
  return stack
}

export const markRead = (driver: TestDriver, stack: CreatedStack, file: string) =>
  driver.app.run(["file", "review", "--worktree", stack.worktree, "--file", file, "--layer", "1"])

export const rebuilt = async (
  driver: TestDriver,
  stack: CreatedStack,
  model: string,
  second: ReadonlyArray<string>,
): Promise<CreatedStack> => {
  const again = await driver.branch.rebuildStack(stack, pullRequests(model, second))
  await driver.app.runLayersSet(again.worktree, stackOf(again))
  return again
}

export const blobIn = async (driver: TestDriver, stack: CreatedStack, file: string): Promise<string> => {
  const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1"])
  return (shown.envelope as Shown).patch.files.find((one) => one.path === file)?.blob ?? ""
}

export const markedByAnOlderAdiff = (file: string, blob: string): string =>
  JSON.stringify({ rangeMarks: { [`${MODEL_BRANCH}:${file}`]: blob } })

export const WIDE = { width: 180, height: 44, review: true }

export const railRows = (frame: string): ReadonlyArray<string> =>
  frame
    .split("\n")
    .slice(1)
    .map((line) => (line.split("│")[1] ?? "").trimEnd())

export const partlyReadTests = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await stacked(driver)
  await markRead(driver, stack, TESTS)
  return rebuilt(driver, stack, MODEL_FILE, RENAMED_SECOND_TEST)
}

export const IMPORTED_TESTS = ['import { invite } from "./invite"', "", ...FIRST_TEST, "", ...SECOND_TEST]

export const MOVED_IMPORT_TESTS = [
  'import { invite } from "./common/invite"',
  "",
  ...FIRST_TEST,
  "",
  SECOND_TEST[0] ?? "",
  '  expect(invitation("A@b.c").email).toBe("A@b.c")',
  SECOND_TEST[2] ?? "",
]

export type Since = {
  readonly path: string
  readonly reviewed: string
  readonly kept: boolean
  readonly changes: {
    readonly imports: number
    readonly renamed: ReadonlyArray<{ readonly from: string; readonly to: string }>
    readonly other: number
  }
}

export const testsWith = (lines: ReadonlyArray<string>): ReadonlyArray<StackedCommit> => [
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

export const readThenRenamed = async (driver: TestDriver): Promise<{ stack: CreatedStack; reviewed: string }> => {
  const stack = await driver.branch.createStack({ name: "team-invitations", commits: testsWith(IMPORTED_TESTS) })
  await driver.app.runLayersSet(stack.worktree, stackOf(stack))
  const reviewed = await blobIn(driver, stack, TESTS)
  await markRead(driver, stack, TESTS)
  const again = await driver.branch.rebuildStack(stack, testsWith(MOVED_IMPORT_TESTS))
  await driver.app.runLayersSet(again.worktree, stackOf(again))
  return { stack: again, reviewed }
}

export const sinceIn = async (driver: TestDriver, stack: CreatedStack): Promise<ReadonlyArray<Since>> => {
  const shown = (await driver.app.runLayersShow(stack.worktree)).envelope as {
    layers: { layers: ReadonlyArray<{ readonly address: string; readonly since?: ReadonlyArray<Since> }> }
  }
  return shown.layers.layers.find((layer) => layer.address === "1")?.since ?? []
}

export const NEARLY_MODEL = [MODEL[0] ?? "", "  readonly email: string | undefined", ...MODEL.slice(2)]

export const pairedByGit = (): ReadonlyArray<StackedCommit> => [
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

export const LEGACY = "src/legacy-invite.ts"

export const deletingStack = (): ReadonlyArray<StackedCommit> => [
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

export const byCommit = (stack: CreatedStack): LayersInput => ({
  summary: "Team invitations as two pull requests.",
  layers: [
    { title: "Invitation model", ref: stack.commits[0] ?? "" },
    { title: "Drop the old model", ref: stack.commits[1] ?? "" },
  ],
})

export const markInSecondAsThePageDoes = async (driver: TestDriver, stack: CreatedStack, file: string) => {
  const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "2"])
  const blob = (shown.envelope as Shown).patch.files.find((one) => one.path === file)?.blob ?? ""
  return driver.app.run(["file", "review", "--worktree", stack.worktree, "--file", file, "--layer", "2", "--blob", blob])
}

export const deletedEarlyInItsSection = (): ReadonlyArray<StackedCommit> => [
  ...deletingStack(),
  { message: "Mail the invitation", files: [{ path: "src/mail.ts", lines: [...MAIL, "export const sent = 1"] }] },
]

export const sectionOfTwoCommits = (stack: CreatedStack): LayersInput => ({
  summary: "Team invitations as two pull requests.",
  layers: [
    { title: "Invitation model", ref: stack.commits[0] ?? "" },
    { title: "Drop the old model and mail it", ref: stack.commits[2] ?? "" },
  ],
})

export const RENAMED_MODEL_FILE = "src/invitation.ts"

export const TEAM_MODEL = [
  "export type Invitation = {",
  "  readonly email: string",
  "  readonly team: string",
  '  readonly role: "member" | "admin"',
  "  readonly invitedAt: Date",
  "}",
  "",
  "export const invite = (email: string, team: string): Invitation => ({",
  "  email,",
  "  team,",
  '  role: "member",',
  "  invitedAt: new Date(),",
  "})",
]

export const TEAM_MODEL_RENAMED_INSIDE = [
  "export type TeamInvitation = {",
  ...TEAM_MODEL.slice(1, 7),
  "export const invitation = (email: string, team: string): TeamInvitation => ({",
  ...TEAM_MODEL.slice(8),
]

export const modelUnder = (path: string, lines: ReadonlyArray<string>): ReadonlyArray<StackedCommit> => [
  {
    message: "Invitation model",
    branch: MODEL_BRANCH,
    files: [
      { path, lines },
      { path: TESTS, lines: tests(SECOND_TEST) },
    ],
  },
  { message: "Send the email", files: [{ path: "src/mail.ts", lines: MAIL }] },
]

export const readThenMoved = async (driver: TestDriver): Promise<{ stack: CreatedStack; reviewed: string }> => {
  const stack = await driver.branch.createStack({ name: "team-invitations", commits: modelUnder(MODEL_FILE, TEAM_MODEL) })
  await driver.app.runLayersSet(stack.worktree, stackOf(stack))
  const reviewed = await blobIn(driver, stack, MODEL_FILE)
  await markRead(driver, stack, MODEL_FILE)
  const again = await driver.branch.rebuildStack(stack, modelUnder(RENAMED_MODEL_FILE, TEAM_MODEL_RENAMED_INSIDE))
  await driver.app.runLayersSet(again.worktree, stackOf(again))
  return { stack: again, reviewed }
}

export const commentedThenMoved = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack({ name: "team-invitations", commits: modelUnder(MODEL_FILE, TEAM_MODEL) })
  await driver.app.runLayersSet(stack.worktree, stackOf(stack))
  await driver.app.runComment({ branch: stack.name, file: MODEL_FILE, start: 3, end: 3, body: COMMENTED, layer: "1" })
  const again = await driver.branch.rebuildStack(stack, modelUnder(RENAMED_MODEL_FILE, TEAM_MODEL_RENAMED_INSIDE))
  await driver.app.runLayersSet(again.worktree, stackOf(again))
  return again
}

export type Listed = {
  readonly file: string
  readonly layerFile?: string
  readonly layerOutdated?: boolean
  readonly layerLines?: { readonly side: string; readonly start: number; readonly end: number }
}

export const listedIn = async (driver: TestDriver, stack: CreatedStack): Promise<ReadonlyArray<Listed>> => {
  const listed = await driver.app.run(["comment", "list", "--worktree", stack.worktree])
  return (listed.envelope as { comments: ReadonlyArray<Listed> }).comments
}

export const COMMENTED = "why a team, not an id"

export const diffOf = (frame: string): string =>
  frame
    .split("\n")
    .map((line) => line.split("│").slice(3, -3).join("│"))
    .join("\n")

export const MODEL_OPENING_AS_TESTS = [...FIRST_TEST, "", ...MODEL]

export const readTestsBesideTheirTwin = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack({
    name: "team-invitations",
    commits: modelUnder(MODEL_FILE, MODEL_OPENING_AS_TESTS),
  })
  await driver.app.runLayersSet(stack.worktree, stackOf(stack))
  await markRead(driver, stack, TESTS)
  return stack
}
