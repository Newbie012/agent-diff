import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"
import type { CreatedStack, LayersInput } from "./index.ts"

const MODEL = ["export type Invitation = {", "  readonly email: string", "}"]
const RENAMED_MODEL = ["export type Invitation = {", "  readonly address: string", "}"]
const FIRST_TEST = ['test("invites by email", () => {', "  expect(invite(\"a@b.c\")).toBeDefined()", "})"]
const SECOND_TEST = [
  'test("invites by email", () => {',
  "  expect(invite(\"a@b.c\").email).toBe(\"a@b.c\")",
  "  expect(sent()).toHaveLength(1)",
  "})",
]
const MAIL = ["export const send = (invitation: Invitation) =>", "  mailer.deliver(invitation.email)"]
const ACCEPT = ["export const accept = (token: string) =>", "  invitations.claim(token)"]

const MODEL_BRANCH = "invitations-model"
const MAIL_BRANCH = "invitations-mail"

const threePullRequests = {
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
        { title: MODEL_TITLE, ref: MODEL_BRANCH },
        { title: MAIL_TITLE, ref: MAIL_BRANCH },
      ],
    },
    { title: ACCEPT_TITLE, ref: stack.name },
  ],
})

type Taken = {
  readonly id: string
  readonly file: string
  readonly start: number
  readonly end: number
  readonly layer?: string
  readonly layerAddress?: string
  readonly ticket?: string
  readonly layerAt?: string
}

type Listed = { readonly id: string; readonly settled: boolean }

type Layer = {
  readonly address: string
  readonly read?: ReadonlyArray<string>
  readonly open?: number
  readonly stand?: string
  readonly parts?: ReadonlyArray<{ readonly path: string; readonly open?: number }>
}

type Drafted = {
  readonly file: string
  readonly start: number
  readonly end: number
  readonly layerAt?: string
  readonly layerLines?: { readonly side: string; readonly start: number; readonly end: number }
}

type Progress = {
  readonly reviewed: ReadonlyArray<string>
  readonly stack?: { readonly read: number; readonly total: number }
}

type Sectioned = { readonly body: string; readonly section: string }

const sectionsOf = (envelope: unknown): ReadonlyArray<Sectioned> =>
  (envelope as { comments: ReadonlyArray<Sectioned> }).comments

const takenOf = (envelope: unknown): ReadonlyArray<Taken> => (envelope as { comments: ReadonlyArray<Taken> }).comments

const listedOf = (envelope: unknown): ReadonlyArray<Listed> =>
  (envelope as { comments: ReadonlyArray<Listed> }).comments

const layersOf = (envelope: unknown): ReadonlyArray<Layer> =>
  (envelope as { layers: { layers: ReadonlyArray<Layer> } }).layers.layers

const progressOf = (envelope: unknown): Progress => envelope as Progress

const pathsOf = (envelope: unknown): ReadonlyArray<string> =>
  (envelope as { patch: { files: ReadonlyArray<{ path: string }> } }).patch.files.map((file) => file.path).toSorted()

const readIn = (layers: ReadonlyArray<Layer>, address: string): ReadonlyArray<string> =>
  layers.find((layer) => layer.address === address)?.read ?? []

const stacked = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack(threePullRequests)
  await driver.app.runLayersSet(stack.worktree, stackOf(stack))
  return stack
}

const markRead = (driver: TestDriver, stack: CreatedStack, file: string, layer: string) =>
  driver.app.run(["file", "review", "--worktree", stack.worktree, "--file", file, "--layer", layer])

describe("when the reviewer sends a comment in a sublayer of a stack", () => {
  test("then comment take hands the agent the comment at its head lines with the sublayer's address and commit", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await driver.app.runComment({
      branch: stack.name,
      file: "src/mail.ts",
      start: 2,
      end: 2,
      body: "deliver what, exactly",
      layer: "1.2",
    })

    // ASSERT
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)
    expect(taken).toMatchObject({
      file: "src/mail.ts",
      start: 2,
      end: 2,
      layer: MAIL_TITLE,
      layerAddress: "1.2",
      ticket: INVITATIONS,
      layerAt: stack.commits[1],
    })
  })

  test("then comment resolve settles the comment by the id the agent was handed", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await driver.app.runComment({
      branch: stack.name,
      file: "src/mail.ts",
      start: 2,
      end: 2,
      body: "deliver what, exactly",
      layer: "1.2",
    })
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)

    // ACT
    await driver.app.run(["comment", "resolve", "--worktree", stack.worktree, "--id", taken?.id ?? ""])

    // ASSERT
    const listed = listedOf((await driver.app.run(["comment", "list", "--worktree", stack.worktree])).envelope)
    expect(listed.map(({ id, settled }) => ({ id, settled }))).toEqual([{ id: taken?.id, settled: true }])
  })

  test("then layers show counts the open thread in that sublayer and in no other layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await driver.app.runComment({
      branch: stack.name,
      file: "src/invite.test.ts",
      start: 3,
      end: 3,
      body: "what does sent() count",
      layer: "1.2",
    })

    // ASSERT
    const layers = layersOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(layers.map((layer) => ({ address: layer.address, open: layer.open }))).toEqual([
      { address: "1.1", open: 0 },
      { address: "1.2", open: 1 },
      { address: "2", open: 0 },
    ])
  })
})

describe("when the reviewer comments on a file the stack writes twice, in the earlier sublayer", () => {
  test("then comment send reads the lines in the earlier sublayer's diff and the agent takes them where they sit at the head", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await driver.app.runComment({
      branch: stack.name,
      file: "src/invite.test.ts",
      start: 3,
      end: 3,
      body: "close the test after the email check",
      layer: "1.1",
    })

    // ASSERT
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)
    expect(taken).toMatchObject({ file: "src/invite.test.ts", start: 4, end: 4, layerAddress: "1.1" })
  })

  test("then comment list names the lines the comment was written on in the earlier sublayer's diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await driver.app.runComment({
      branch: stack.name,
      file: "src/invite.test.ts",
      start: 3,
      end: 3,
      body: "close the test after the email check",
      layer: "1.1",
    })

    // ASSERT
    const listed = await driver.app.run(["comment", "list", "--worktree", stack.worktree])
    expect(listedOf(listed.envelope)).toMatchObject([
      { start: 4, end: 4, layerAddress: "1.1", layerLines: { side: "new", start: 3, end: 3 } },
    ])
  })
})

const REWRITTEN = "is defined enough here"

const commentOnARewrittenLine = (driver: TestDriver, stack: CreatedStack) =>
  driver.app.runComment({
    branch: stack.name,
    file: "src/invite.test.ts",
    start: 2,
    end: 2,
    body: REWRITTEN,
    layer: "1.1",
  })

describe("when the reviewer comments in a sublayer on a line of the test that a later sublayer rewrote", () => {
  test("then layers show counts the open thread in the sublayer it was written in", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await commentOnARewrittenLine(driver, stack)

    // ASSERT
    const layers = layersOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(layers.map((layer) => ({ address: layer.address, open: layer.open }))).toEqual([
      { address: "1.1", open: 1 },
      { address: "1.2", open: 0 },
      { address: "2", open: 0 },
    ])
  })

  test("then layers show counts the thread on the test's part of that sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await commentOnARewrittenLine(driver, stack)

    // ASSERT
    const layers = layersOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    const parts = layers.find((layer) => layer.address === "1.1")?.parts ?? []
    expect(parts.find((part) => part.path === "src/invite.test.ts")?.open).toBe(1)
  })

  test("then comment list files the thread as not picked up, not among the ones the branch moved past", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await commentOnARewrittenLine(driver, stack)

    // ASSERT
    const listed = sectionsOf((await driver.app.run(["comment", "list", "--worktree", stack.worktree])).envelope)
    expect(listed.map(({ body, section }) => ({ body, section }))).toEqual([{ body: REWRITTEN, section: "filed" }])
  })
})

describe("when the agent answers a comment written in a sublayer on a line a later sublayer rewrote", () => {
  test("then comment list files the thread as answered, where the reviewer's pile of threads counts it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await commentOnARewrittenLine(driver, stack)
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)

    // ACT
    await driver.app.runAnswer({ worktree: stack.worktree, id: taken?.id ?? "", body: "it checks the email now" })

    // ASSERT
    const listed = sectionsOf((await driver.app.run(["comment", "list", "--worktree", stack.worktree])).envelope)
    expect(listed.map(({ body, section }) => ({ body, section }))).toEqual([{ body: REWRITTEN, section: "answered" }])
  })
})

const draftIn = (driver: TestDriver, stack: CreatedStack, layer: string, line = 3) =>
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

const draftsOf = (envelope: unknown): ReadonlyArray<Drafted> => (envelope as { drafts: ReadonlyArray<Drafted> }).drafts

describe("when the reviewer holds a note in the earlier sublayer of somebody else's stack", () => {
  test("then draft list names the sublayer's commit and the lines the note was written on in its diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await draftIn(driver, stack, "1.1")

    // ASSERT
    const listed = await driver.app.run(["draft", "list", "--repo", driver.repoPath, "--branch", stack.name])
    expect(draftsOf(listed.envelope)).toMatchObject([
      {
        file: "src/invite.test.ts",
        start: 4,
        end: 4,
        layerAt: stack.commits[0],
        layerLines: { side: "new", start: 3, end: 3 },
      },
    ])
  })

  test("then draft send posts the note on the line where it sits at the pull request's head", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await draftIn(driver, stack, "1.1")
    await driver.forge.holds([{ branch: stack.name, author: "dana", head: stack.commits[2] ?? "" }])

    // ACT
    const sent = await driver.app.run(["draft", "send", "--repo", driver.repoPath, "--branch", stack.name])

    // ASSERT
    expect(sent.code).toBe(0)
    const posted = await driver.forge.posted()
    expect(posted?.comments.map(({ path, line }) => ({ path, line }))).toEqual([{ path: "src/invite.test.ts", line: 4 }])
  })
})

describe("when the reviewer holds a note in a sublayer of somebody else's stack on a line a later sublayer rewrote", () => {
  test("then draft send keeps the note held and names it, since the pull request's diff has no line for it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await draftIn(driver, stack, "1.1", 2)
    await driver.forge.holds([{ branch: stack.name, author: "dana", head: stack.commits[2] ?? "" }])

    // ACT
    const sent = await driver.app.run(["draft", "send", "--repo", driver.repoPath, "--branch", stack.name])

    // ASSERT
    const said = sent.envelope as { ok: boolean; error: { type: string; kept: ReadonlyArray<string> } }
    expect(said.ok).toBe(false)
    expect(said.error.type).toBe("NoLineAtHead")
    expect(said.error.kept).toHaveLength(1)
    expect(await driver.forge.posted()).toBeUndefined()
    const listed = await driver.app.run(["draft", "list", "--repo", driver.repoPath, "--branch", stack.name])
    expect(draftsOf(listed.envelope)).toHaveLength(1)
  })
})

describe("when the reviewer marks a file read in one sublayer of a stack", () => {
  test("then layers show lists the file read in that sublayer only", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await markRead(driver, stack, "src/invite.test.ts", "1.1")

    // ASSERT
    const layers = layersOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(readIn(layers, "1.1")).toEqual(["src/invite.test.ts"])
    expect(readIn(layers, "1.2")).toEqual([])
  })

  test("then review progress counts one stack entry read and leaves the branch's files unread", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    await markRead(driver, stack, "src/invite.test.ts", "1.1")

    // ASSERT
    const progress = progressOf((await driver.app.runProgress(stack.name)).envelope)
    expect(progress.stack).toEqual({ read: 1, total: 5 })
    expect(progress.reviewed).toEqual([])
  })
})

describe("when the agent force-pushes a sublayer whose file the reviewer marked read", () => {
  test("then layers show lists the file unread in that sublayer and names the sublayer moved", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await markRead(driver, stack, "src/invite.ts", "1.1")
    await markRead(driver, stack, "src/mail.ts", "1.2")

    // ACT
    await driver.branch.forcePush(stack, { branch: MODEL_BRANCH, files: [{ path: "src/invite.ts", lines: RENAMED_MODEL }] })

    // ASSERT
    const shown = (await driver.app.runLayersShow(stack.worktree)).envelope as {
      layers: { stale: boolean; moved: ReadonlyArray<{ address: string }>; layers: ReadonlyArray<Layer> }
    }
    expect(shown.layers.stale).toBe(true)
    expect(shown.layers.moved.map((one) => one.address)).toEqual(["1.1"])
    expect(readIn(shown.layers.layers, "1.1")).toEqual([])
    expect(readIn(shown.layers.layers, "1.2")).toEqual(["src/mail.ts"])
  })
})

describe("when a stack of branches is reviewed with no base set", () => {
  test("then patch show reads the branch's diff from the stack's bottom", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree])

    // ASSERT
    expect(pathsOf(shown.envelope)).toEqual(["src/accept.ts", "src/invite.test.ts", "src/invite.ts", "src/mail.ts"])
  })

  test("then patch show --layer 1.1 reads the first pull request from the stack's bottom", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1.1"])

    // ASSERT
    expect(pathsOf(shown.envelope)).toEqual(["src/invite.test.ts", "src/invite.ts"])
  })
})

describe("when the reviewer sets a base on a stack of branches", () => {
  test("then patch show reads the branch's diff from the base the reviewer set", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await stacked(driver)
    await driver.app.run(["base", "set", "--worktree", stack.worktree, "--base", MODEL_BRANCH])

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree])

    // ASSERT
    expect(pathsOf(shown.envelope)).toEqual(["src/accept.ts", "src/invite.test.ts", "src/mail.ts"])
  })
})
