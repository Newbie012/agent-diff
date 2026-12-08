import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import type { CreatedStack, LayersInput } from "../index.ts"
import { ACCEPT, ACCEPT_TITLE, HELD, INVITATIONS, NOTE, WIDE, diffOf, headerOf } from "./fixture.ts"

const TYPE_TITLE = "The invitation type"

const SEND_TITLE = "Sending the email"

const INVITE = [
  "export type Invitation = {",
  "  readonly email: string",
  "}",
  "export const send = (invitation: Invitation) => {",
  "  const to = invitation.email.trim()",
  "  const subject = `You are invited`",
  "  const body = `Join the team`",
  "  const sent = mailer.deliver({ to, subject, body })",
  "  return sent",
  "}",
]

const onePullRequestInParts = {
  name: "team-invitations",
  commits: [
    { message: "Invitations", files: [{ path: "src/invite.ts", lines: INVITE }] },
    { message: "Accept flow", files: [{ path: "src/accept.ts", lines: ACCEPT }] },
  ],
}

const inParts = (stack: CreatedStack): LayersInput => ({
  summary: "The first pull request read in two parts.",
  layers: [
    {
      title: INVITATIONS,
      ref: stack.commits[0] ?? "",
      layers: [
        { title: TYPE_TITLE, spans: [{ path: "src/invite.ts", start: 1, end: 2 }] },
        { title: SEND_TITLE, spans: [{ path: "src/invite.ts", start: 3, end: 10 }] },
      ],
    },
    { title: ACCEPT_TITLE, ref: stack.name },
  ],
})

const opened = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack(onePullRequestInParts)
  await driver.app.runLayersSet(stack.worktree, inParts(stack))
  return stack
}

const holdComments = async (driver: TestDriver): Promise<void> => {
  await driver.screen.pressKeys([","])
  await driver.screen.pressKeys(["j", "j", "j", "j", "j", "j", "j", "RETURN"])
  await driver.screen.pressEscape()
}

describe("when a reviewer reads part 1.1 of a ranged ticket in the terminal", () => {
  test("then part 1.1's diff of the file folds the rows part 1.2 holds and names layer 1.2", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.1")
    const diff = diffOf(frame)
    expect(diff).toContain("readonly email: string")
    expect(diff).toContain("layer 1.2 explains them")
    expect(diff).not.toContain("mailer.deliver")
  })

  test("then part 1.2's diff of the same file shows the rows its spans hold", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.2")
    expect(diffOf(frame)).toContain("mailer.deliver")
  })
})

describe("when the agent gets a comment written in part 1.2 of a ranged ticket", () => {
  test("then part 1.2's diff in the terminal shows the comment under the line it was written on", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)
    await driver.app.runComment({ branch: stack.name, file: "src/invite.ts", start: 8, end: 8, body: NOTE, layer: "1.2" })
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.2")
    const diff = diffOf(frame)
    expect(diff.indexOf(NOTE)).toBeGreaterThan(diff.indexOf("mailer.deliver"))
  })

  test("then part 1.1's diff of the same file does not show the comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)
    await driver.app.runComment({ branch: stack.name, file: "src/invite.ts", start: 8, end: 8, body: NOTE, layer: "1.2" })

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.1")
    expect(diffOf(frame)).not.toContain(NOTE)
  })
})

describe("when a reviewer holds a note in part 1.2 of a ranged ticket until the review is sent", () => {
  test("then part 1.2's diff shows the held note as waiting to be sent", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)
    await holdComments(driver)
    await driver.screen.pressKeys(["]", "j", "j"])

    // ACT
    await driver.screen.writeComment(HELD)

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.2")
    const diff = diffOf(frame)
    expect(diff).toContain("waiting to be sent")
    expect(diff.indexOf(HELD)).toBeGreaterThan(diff.indexOf("export const send"))
  })

  test("then part 1.1's diff of the same file does not show the held note", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)
    await holdComments(driver)
    await driver.screen.pressKeys(["]", "j", "j"])
    await driver.screen.writeComment(HELD)

    // ACT
    await driver.screen.pressKeys(["["])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("in layer 1.1")
    expect(diffOf(frame)).not.toContain(HELD)
  })
})
