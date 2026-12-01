import type { CreatedStack, LayersInput, TestDriver } from "../index.ts"

export const MODEL = ["export type Invitation = {", "  readonly email: string", "}"]

export const RENAMED_MODEL = ["export type Invitation = {", "  readonly address: string", "}"]

export const FIRST_TEST = ['test("invites by email", () => {', "  expect(invite(\"a@b.c\")).toBeDefined()", "})"]

export const SECOND_TEST = [
  'test("invites by email", () => {',
  "  expect(invite(\"a@b.c\").email).toBe(\"a@b.c\")",
  "  expect(sent()).toHaveLength(1)",
  "})",
]

export const MAIL = ["export const send = (invitation: Invitation) =>", "  mailer.deliver(invitation.email)"]

export const ACCEPT = ["export const accept = (token: string) =>", "  invitations.claim(token)"]

export const MODEL_BRANCH = "invitations-model"

export const MAIL_BRANCH = "invitations-mail"

export const threePullRequests = {
  name: "team-invitations",
  commits: [
    {
      message: "Invitation model",
      branch: MODEL_BRANCH,
      files: [
        { path: "src/invite.ts", lines: MODEL },
        { path: "src/invite.test.ts", lines: FIRST_TEST },
      ],
    },
    {
      message: "Send the email",
      branch: MAIL_BRANCH,
      files: [
        { path: "src/mail.ts", lines: MAIL },
        { path: "src/invite.test.ts", lines: SECOND_TEST },
      ],
    },
    { message: "Accept flow", files: [{ path: "src/accept.ts", lines: ACCEPT }] },
  ],
}

export const INVITATIONS = "Team invitations"

export const MODEL_TITLE = "Invitation model"

export const MAIL_TITLE = "Send the email"

export const ACCEPT_TITLE = "Accept flow"

export const stackOf = (stack: CreatedStack): LayersInput => ({
  summary: "Team invitations as three pull requests.",
  layers: [
    {
      title: INVITATIONS,
      note: "An owner invites a teammate by email.",
      layers: [
        { title: MODEL_TITLE, ref: MODEL_BRANCH },
        { title: MAIL_TITLE, ref: MAIL_BRANCH },
      ],
    },
    { title: ACCEPT_TITLE, ref: stack.name },
  ],
})

export type Taken = {
  readonly id: string
  readonly file: string
  readonly start: number
  readonly end: number
  readonly layer?: string
  readonly layerAddress?: string
  readonly ticket?: string
  readonly layerAt?: string
}

export type Listed = { readonly id: string; readonly settled: boolean }

export type Layer = {
  readonly address: string
  readonly read?: ReadonlyArray<string>
  readonly open?: number
  readonly stand?: string
  readonly parts?: ReadonlyArray<{ readonly path: string; readonly open?: number }>
}

export type Drafted = {
  readonly file: string
  readonly start: number
  readonly end: number
  readonly layerAt?: string
  readonly layerLines?: { readonly side: string; readonly start: number; readonly end: number }
}

export type Progress = {
  readonly reviewed: ReadonlyArray<string>
  readonly stack?: { readonly read: number; readonly total: number }
}

export type Sectioned = { readonly body: string; readonly section: string }

export const sectionsOf = (envelope: unknown): ReadonlyArray<Sectioned> =>
  (envelope as { comments: ReadonlyArray<Sectioned> }).comments

export const takenOf = (envelope: unknown): ReadonlyArray<Taken> => (envelope as { comments: ReadonlyArray<Taken> }).comments

export const listedOf = (envelope: unknown): ReadonlyArray<Listed> =>
  (envelope as { comments: ReadonlyArray<Listed> }).comments

export const layersOf = (envelope: unknown): ReadonlyArray<Layer> =>
  (envelope as { layers: { layers: ReadonlyArray<Layer> } }).layers.layers

export const progressOf = (envelope: unknown): Progress => envelope as Progress

export const pathsOf = (envelope: unknown): ReadonlyArray<string> =>
  (envelope as { patch: { files: ReadonlyArray<{ path: string }> } }).patch.files.map((file) => file.path).toSorted()

export const readIn = (layers: ReadonlyArray<Layer>, address: string): ReadonlyArray<string> =>
  layers.find((layer) => layer.address === address)?.read ?? []

export const stacked = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack(threePullRequests)
  await driver.app.runLayersSet(stack.worktree, stackOf(stack))
  return stack
}

export const markRead = (driver: TestDriver, stack: CreatedStack, file: string, layer: string) =>
  driver.app.run(["file", "review", "--worktree", stack.worktree, "--file", file, "--layer", layer])

export const REWRITTEN = "is defined enough here"

export const commentOnARewrittenLine = (driver: TestDriver, stack: CreatedStack) =>
  driver.app.runComment({
    branch: stack.name,
    file: "src/invite.test.ts",
    start: 2,
    end: 2,
    body: REWRITTEN,
    layer: "1.1",
  })

export const draftIn = (driver: TestDriver, stack: CreatedStack, layer: string, line = 3) =>
  driver.app.run([
    "draft",
    "add",
    "--repo",
    driver.repoPath,
    "--branch",
    stack.name,
    "--file",
    "src/invite.test.ts",
    "--start",
    String(line),
    "--end",
    String(line),
    "--body",
    "close the test after the email check",
    "--layer",
    layer,
  ])

export const draftsOf = (envelope: unknown): ReadonlyArray<Drafted> => (envelope as { drafts: ReadonlyArray<Drafted> }).drafts
