import type { CreatedStack, LayersInput, TestDriver } from "../index.ts"

export const MODEL = ["export type Invitation = {", "  readonly email: string", "}"]

export const FIRST_TEST = ['test("invites by email", () => {', '  expect(invite("a@b.c")).toBeDefined()', "})"]

export const SECOND_TEST = [
  'test("invites by email", () => {',
  '  expect(invite("a@b.c").email).toBe("a@b.c")',
  "  expect(sent()).toHaveLength(1)",
  "})",
]

export const MAIL = ["export const send = (invitation: Invitation) =>", "  mailer.deliver(invitation.email)"]

export const ACCEPT = ["export const accept = (token: string) =>", "  invitations.claim(token)"]

export const threePullRequests = {
  name: "team-invitations",
  commits: [
    {
      message: "Invitation model",
      files: [
        { path: "src/invite.ts", lines: MODEL },
        { path: "src/invite.test.ts", lines: FIRST_TEST },
      ],
    },
    {
      message: "Send the email",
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
        { title: MODEL_TITLE, ref: stack.commits[0] ?? "" },
        { title: MAIL_TITLE, ref: stack.commits[1] ?? "" },
      ],
    },
    { title: ACCEPT_TITLE, ref: stack.name },
  ],
})

export const SHORT = 7

export const short = (commit: string | undefined): string => (commit ?? "").slice(0, SHORT)

export const railRows = (frame: string): ReadonlyArray<string> =>
  frame
    .split("\n")
    .slice(1)
    .map((line) => (line.split("│")[1] ?? "").trimEnd())

export const railOf = (frame: string): string => railRows(frame).join("\n")

export const railText = (frame: string): string => railRows(frame).join(" ").replace(/\s+/g, " ")

export const between = (text: string, from: string, to: string): string => {
  const start = text.indexOf(from)
  const end = text.indexOf(to, start + from.length)
  return start === -1 ? "" : text.slice(start, end === -1 ? undefined : end)
}

export const headerOf = (frame: string): string => frame.split("\n")[0] ?? ""

export const opened = async (driver: TestDriver, document: (stack: CreatedStack) => LayersInput = stackOf) => {
  const stack = await driver.branch.createStack(threePullRequests)
  await driver.app.runLayersSet(stack.worktree, document(stack))
  return stack
}

export const WIDE = { width: 180, height: 44, review: true }

export type Listed = { readonly body: string; readonly layerAddress?: string }

export const listedOf = (envelope: unknown): ReadonlyArray<Listed> =>
  (envelope as { comments: ReadonlyArray<Listed> }).comments

export const diffOf = (frame: string): string =>
  frame
    .split("\n")
    .map((line) => line.split("│").slice(3, -3).join("│"))
    .join("\n")

export const NOTE = "check the email too"

export const commentedInModel = async (driver: TestDriver) => {
  const stack = await opened(driver)
  await driver.screen.open(WIDE)
  await driver.screen.pressKeys(["j", "c"])
  await driver.screen.typeText(NOTE)
  await driver.screen.pressCtrl("s")
  return stack
}

export const panelOf = (frame: string): string =>
  frame
    .split("\n")
    .map((line) => line.split("│").slice(-2).join("│"))
    .join("\n")

export const HELD = "is defined enough here"

export type Drafted = {
  readonly body: string
  readonly layerAt?: string
  readonly layerLines?: { readonly side: string; readonly start: number; readonly end: number }
}

export const heldInModel = async (driver: TestDriver) => {
  const stack = await opened(driver)
  await driver.forge.holds([{ branch: stack.name, author: "dana", head: stack.commits[2] ?? "" }])
  await driver.screen.open(WIDE)
  await driver.screen.untilShown("@dana")
  await driver.screen.pressKeys(["j", "c"])
  await driver.screen.typeText(HELD)
  await driver.screen.pressCtrl("s")
  return stack
}
