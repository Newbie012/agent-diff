import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"
import type { CreatedStack, LayersInput } from "./index.ts"

const MODEL = ["export type Invitation = {", "  readonly email: string", "}"]
const FIRST_TEST = ['test("invites by email", () => {', '  expect(invite("a@b.c")).toBeDefined()', "})"]
const SECOND_TEST = [
  'test("invites by email", () => {',
  '  expect(invite("a@b.c").email).toBe("a@b.c")',
  "  expect(sent()).toHaveLength(1)",
  "})",
]
const MAIL = ["export const send = (invitation: Invitation) =>", "  mailer.deliver(invitation.email)"]
const ACCEPT = ["export const accept = (token: string) =>", "  invitations.claim(token)"]

const threePullRequests = {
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

const INVITATIONS = "Team invitations"
const MODEL_TITLE = "Invitation model"
const MAIL_TITLE = "Send the email"
const ACCEPT_TITLE = "Accept flow"

const stackOf = (stack: CreatedStack): LayersInput => ({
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

const SHORT = 7

const short = (commit: string | undefined): string => (commit ?? "").slice(0, SHORT)

const railRows = (frame: string): ReadonlyArray<string> =>
  frame
    .split("\n")
    .slice(1)
    .map((line) => (line.split("│")[1] ?? "").trimEnd())

const railOf = (frame: string): string => railRows(frame).join("\n")

const railText = (frame: string): string => railRows(frame).join(" ").replace(/\s+/g, " ")

const between = (text: string, from: string, to: string): string => {
  const start = text.indexOf(from)
  const end = text.indexOf(to, start + from.length)
  return start === -1 ? "" : text.slice(start, end === -1 ? undefined : end)
}

const headerOf = (frame: string): string => frame.split("\n")[0] ?? ""

const opened = async (driver: TestDriver, document: (stack: CreatedStack) => LayersInput = stackOf) => {
  const stack = await driver.branch.createStack(threePullRequests)
  await driver.app.runLayersSet(stack.worktree, document(stack))
  return stack
}

const WIDE = { width: 180, height: 44, review: true }

describe("when a reviewer opens a stack of three pull requests in the terminal", () => {
  test("then the layers rail lists the ticket with a sublayer for each of its pull requests", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const rail = railOf(await driver.screen.getFrame())
    expect(rail).toContain(`1 ${INVITATIONS}`)
    expect(rail).toContain(`1.1 ${MODEL_TITLE}`)
    expect(rail).toContain(`1.2 ${MAIL_TITLE}`)
    expect(rail).toContain(`2 ${ACCEPT_TITLE}`)
  })

  test("then each sublayer in the rail lists the files its own pull request changes", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const rail = railOf(await driver.screen.getFrame())
    const model = between(rail, `1.1 ${MODEL_TITLE}`, `1.2 ${MAIL_TITLE}`)
    const mail = between(rail, `1.2 ${MAIL_TITLE}`, `2 ${ACCEPT_TITLE}`)
    expect(model).toContain("invite.test.ts")
    expect(model).toContain("invite.ts")
    expect(model).not.toContain("mail.ts")
    expect(mail).toContain("invite.test.ts")
    expect(mail).toContain("mail.ts")
  })

  test("then the rail names the commits each sublayer runs between", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const [first, second, third] = stack.commits
    const rail = railOf(await driver.screen.getFrame())
    expect(between(rail, `1.2 ${MAIL_TITLE}`, `2 ${ACCEPT_TITLE}`)).toContain(`${short(first)}..${short(second)}`)
    expect(between(rail, `2 ${ACCEPT_TITLE}`, "\n\n")).toContain(`${short(second)}..${short(third)}`)
  })

  test("then the diff of sublayer 1.1 shows the test whole, as the first pull request wrote it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("src/invite.test.ts")
    expect(frame).toContain('expect(invite("a@b.c")).toBeDefined()')
    expect(frame).not.toContain("toHaveLength(1)")
    expect(frame).not.toContain("changed lines")
  })

  test("then the diff of sublayer 1.2 shows the edit the second pull request made to the test", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("src/invite.test.ts")
    expect(headerOf(frame)).toContain("in layer 1.2")
    expect(frame).toContain('expect(invite("a@b.c")).toBeDefined()')
    expect(frame).toContain('expect(invite("a@b.c").email).toBe("a@b.c")')
    expect(frame).toContain("expect(sent()).toHaveLength(1)")
  })

  test("then the diff header names the commits of the sublayer the reviewer reads", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const [first, second] = stack.commits
    expect(headerOf(await driver.screen.getFrame())).toContain(`${short(first)}..${short(second)}`)
  })

  test("then files mode shows the test as the branch's final diff writes it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["s"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("src/invite.test.ts")
    expect(frame).toContain('expect(invite("a@b.c").email).toBe("a@b.c")')
    expect(frame).not.toContain("toBeDefined()")
  })
})

describe("when the branch a layer of the stack names moves after the layers were set", () => {
  test("then the rail marks the layers stale and names the layer whose ref moved", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)
    await driver.branch.changeAndCommit(stack, "src/accept.ts", [...ACCEPT, "export const decline = () => {}"], "Decline too")

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    expect(railText(await driver.screen.getFrame())).toContain("stale, layer 2 moved")
  })
})

describe("when the last layer of the stack stops short of the branch head", () => {
  test("then the rail names the commit the stack ends at", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stoppingShort: (stack: CreatedStack) => LayersInput = (stack) => ({
      layers: [
        { title: MODEL_TITLE, ref: stack.commits[0] ?? "" },
        { title: MAIL_TITLE, ref: stack.commits[1] ?? "" },
      ],
    })
    const stack = await opened(driver, stoppingShort)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    expect(railText(await driver.screen.getFrame())).toContain(`stack ends at ${short(stack.commits[1])}`)
  })
})

type Listed = { readonly body: string; readonly layerAddress?: string }

const listedOf = (envelope: unknown): ReadonlyArray<Listed> =>
  (envelope as { comments: ReadonlyArray<Listed> }).comments

const diffOf = (frame: string): string =>
  frame
    .split("\n")
    .map((line) => line.split("│").slice(3, -3).join("│"))
    .join("\n")

const NOTE = "check the email too"

const commentedInModel = async (driver: TestDriver) => {
  const stack = await opened(driver)
  await driver.screen.open(WIDE)
  await driver.screen.pressKeys(["j", "c"])
  await driver.screen.typeText(NOTE)
  await driver.screen.pressCtrl("s")
  return stack
}

describe("when a reviewer comments on a line of the test in sublayer 1.1's diff", () => {
  test("then comment list names the comment with sublayer 1.1's address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await commentedInModel(driver)

    // ASSERT
    const listed = listedOf((await driver.app.run(["comment", "list", "--worktree", stack.worktree])).envelope)
    expect(listed.map(({ body, layerAddress }) => ({ body, layerAddress }))).toEqual([{ body: NOTE, layerAddress: "1.1" }])
  })

  test("then sublayer 1.1's diff shows the comment under the line it was written on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await commentedInModel(driver)

    // ACT
    const frame = await driver.screen.getFrame()

    // ASSERT
    const diff = diffOf(frame)
    expect(diff).toContain(NOTE)
    expect(diff.indexOf(NOTE)).toBeGreaterThan(diff.indexOf("toBeDefined()"))
  })

  test("then sublayer 1.2's diff of the same test does not show the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await commentedInModel(driver)

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.2")
    expect(diffOf(frame)).not.toContain(NOTE)
  })
})

describe("when a reviewer marks the test read in sublayer 1.1", () => {
  test("then the rail marks the test read under sublayer 1.1 and unread under sublayer 1.2", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    const rail = railOf(await driver.screen.getFrame())
    expect(between(rail, `1.1 ${MODEL_TITLE}`, `1.2 ${MAIL_TITLE}`)).toMatch(/✓\s+invite\.test\.ts/)
    expect(between(rail, `1.2 ${MAIL_TITLE}`, `2 ${ACCEPT_TITLE}`)).not.toMatch(/✓\s+invite\.test\.ts/)
  })

  test("then layers show lists the test as read in sublayer 1.1 only", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    const shown = await driver.app.runLayersShow(stack.worktree)
    const layers = (shown.envelope as { layers: { layers: ReadonlyArray<{ address: string; read?: ReadonlyArray<string> }> } }).layers.layers
    expect(layers.map(({ address, read }) => ({ address, read }))).toEqual([
      { address: "1.1", read: ["src/invite.test.ts"] },
      { address: "1.2", read: [] },
      { address: "2", read: [] },
    ])
  })
})

const panelOf = (frame: string): string =>
  frame
    .split("\n")
    .map((line) => line.split("│").slice(-2).join("│"))
    .join("\n")

describe("when a reviewer comments in sublayer 1.1 on a line of the test that sublayer 1.2 rewrote", () => {
  test("then the review panel lists the comment as not picked up, not under the ones the branch moved past", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await commentedInModel(driver)

    // ACT
    await driver.screen.pressTab()

    // ASSERT
    const panel = panelOf(await driver.screen.getFrame())
    expect(panel).toContain("Not picked up")
    expect(panel).not.toContain("The branch moved past these")
    expect(panel.indexOf(NOTE)).toBeGreaterThan(panel.indexOf("Not picked up"))
  })

  test("then opening the comment from the review panel in files mode lands on its line in sublayer 1.1's diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await commentedInModel(driver)
    await driver.screen.pressKeys(["s"])
    await driver.screen.pressTab()

    // ACT
    await driver.screen.pressKeys(["c"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.1")
    const diff = diffOf(frame)
    expect(diff).toContain("toBeDefined()")
    expect(diff.indexOf(NOTE)).toBeGreaterThan(diff.indexOf("toBeDefined()"))
  })
})

describe("when a reviewer marks the test read in sublayer 1.1 of the stack", () => {
  test("then the diff header counts one file of the stack reviewed", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    expect(headerOf(await driver.screen.getFrame())).toContain("1 reviewed")
  })

  test("then files mode counts none of the branch's files reviewed in its header", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)
    await driver.screen.pressKeys(["m"])

    // ACT
    await driver.screen.pressKeys(["s"])

    // ASSERT
    expect(headerOf(await driver.screen.getFrame())).not.toContain("reviewed")
  })
})

const HELD = "is defined enough here"

type Drafted = {
  readonly body: string
  readonly layerAt?: string
  readonly layerLines?: { readonly side: string; readonly start: number; readonly end: number }
}

const heldInModel = async (driver: TestDriver) => {
  const stack = await opened(driver)
  await driver.forge.holds([{ branch: stack.name, author: "dana", head: stack.commits[2] ?? "" }])
  await driver.screen.open(WIDE)
  await driver.screen.untilShown("@dana")
  await driver.screen.pressKeys(["j", "c"])
  await driver.screen.typeText(HELD)
  await driver.screen.pressCtrl("s")
  return stack
}

describe("when a reviewer holds a note for the author in sublayer 1.1 of somebody else's stack", () => {
  test("then draft list names sublayer 1.1's commit and the line the note was written on in its diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const stack = await heldInModel(driver)

    // ASSERT
    const listed = await driver.app.run(["draft", "list", "--repo", driver.repoPath, "--branch", stack.name])
    const drafts = (listed.envelope as { drafts: ReadonlyArray<Drafted> }).drafts
    expect(drafts.map(({ body, layerAt, layerLines }) => ({ body, layerAt, layerLines }))).toEqual([
      { body: HELD, layerAt: stack.commits[0], layerLines: { side: "new", start: 2, end: 2 } },
    ])
  })

  test("then sublayer 1.1's diff shows the held note under the line it was written on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await heldInModel(driver)

    // ACT
    const frame = await driver.screen.getFrame()

    // ASSERT
    const diff = diffOf(frame)
    expect(diff).toContain(HELD)
    expect(diff.indexOf(HELD)).toBeGreaterThan(diff.indexOf("toBeDefined()"))
  })

  test("then sublayer 1.2's diff of the same test does not show the held note", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await heldInModel(driver)

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.2")
    expect(diffOf(frame)).not.toContain(HELD)
  })
})
