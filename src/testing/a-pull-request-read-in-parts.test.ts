import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"
import type { CreatedStack, LayerInput, LayersInput } from "./index.ts"

const MODEL = ["export type Invitation = {", "  readonly email: string", "}"]
const MAIL = ["export const send = (invitation: Invitation) =>", "  mailer.deliver(invitation.email)"]
const TEST = ['test("invites by email", () => {', "  expect(send(invitation)).toBeDefined()", "})"]
const ACCEPT = ["export const accept = (token: string) =>", "  invitations.claim(token)"]
const DECLINE = ["export const decline = (token: string) =>", "  invitations.drop(token)"]

const pullRequests = {
  name: "team-invitations",
  commits: [
    {
      message: "Invitations",
      files: [
        { path: "src/invite.ts", lines: MODEL },
        { path: "src/mail.ts", lines: MAIL },
        { path: "src/invite.test.ts", lines: TEST },
      ],
    },
    { message: "Accept flow", files: [{ path: "src/accept.ts", lines: ACCEPT }] },
    { message: "Decline flow", files: [{ path: "src/decline.ts", lines: DECLINE }] },
  ],
}

const INVITATIONS = "Team invitations"
const MODEL_TITLE = "The invitation type"
const MAIL_TITLE = "Sending the email"
const ACCEPT_TITLE = "Accept flow"

const MODEL_PART: LayerInput = { title: MODEL_TITLE, spans: [{ path: "src/invite.ts", start: 1, end: 3 }] }

const MAIL_PART: LayerInput = {
  title: MAIL_TITLE,
  spans: [
    { path: "src/mail.ts", start: 1, end: 2 },
    { path: "src/invite.test.ts", start: 1, end: 3 },
  ],
}

const inParts = (stack: CreatedStack, parts: ReadonlyArray<LayerInput> = [MODEL_PART, MAIL_PART]): LayersInput => ({
  summary: "Team invitations, the first pull request read in parts.",
  layers: [
    { title: INVITATIONS, note: "An owner invites a teammate by email.", ref: stack.commits[0] ?? "", layers: parts },
    { title: ACCEPT_TITLE, ref: stack.commits[1] ?? "" },
  ],
})

type Layer = {
  readonly address: string
  readonly files: ReadonlyArray<string>
  readonly added: number
  readonly removed: number
  readonly at?: string
  readonly open?: number
}

type Report = {
  readonly layers: ReadonlyArray<Layer>
  readonly uncovered: ReadonlyArray<{ readonly path: string; readonly start: number; readonly end: number; readonly address?: string }>
}

type Refusal = { readonly type: string; readonly reason: string }

type Row = { readonly kind: string; readonly new?: number; readonly layers?: ReadonlyArray<number> }

type File = { readonly path: string; readonly hunks: ReadonlyArray<{ readonly rows: ReadonlyArray<Row> }> }

type Taken = { readonly layerAddress?: string; readonly ticket?: string; readonly layerAt?: string }

const reportOf = (envelope: unknown): Report => (envelope as { layers: Report }).layers

const refusalOf = (envelope: unknown): Refusal => (envelope as { error: Refusal }).error

const filesOf = (envelope: unknown): ReadonlyArray<File> =>
  (envelope as { patch: { files: ReadonlyArray<File> } }).patch.files

const takenOf = (envelope: unknown): ReadonlyArray<Taken> => (envelope as { comments: ReadonlyArray<Taken> }).comments

describe("when a ticket names one pull request's range and its sublayers slice that pull request by spans", () => {
  test("then layers show lists each sublayer's own files of the ticket's diff and the lines its spans hold", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, inParts(stack))

    // ASSERT
    expect(written.code).toBe(0)
    const counted = reportOf(written.envelope).layers.map((layer) => ({
      address: layer.address,
      files: layer.files.toSorted(),
      added: layer.added,
      at: layer.at,
    }))
    expect(counted).toEqual([
      { address: "1.1", files: ["src/invite.ts"], added: 3, at: stack.commits[0] },
      { address: "1.2", files: ["src/invite.test.ts", "src/mail.ts"], added: 5, at: stack.commits[0] },
      { address: "2", files: ["src/accept.ts"], added: 2, at: stack.commits[1] },
    ])
  })

  test("then patch show --layer 1.2 reads only the files sublayer 1.2 names from the ticket's diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    await driver.app.runLayersSet(stack.worktree, inParts(stack))

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1.2"])

    // ASSERT
    expect(shown.code).toBe(0)
    expect(filesOf(shown.envelope).map((file) => file.path).toSorted()).toEqual(["src/invite.test.ts", "src/mail.ts"])
  })

  test("then patch show --layer 1 reads the ticket's whole diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    await driver.app.runLayersSet(stack.worktree, inParts(stack))

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1"])

    // ASSERT
    expect(shown.code).toBe(0)
    expect(filesOf(shown.envelope).map((file) => file.path).toSorted()).toEqual([
      "src/invite.test.ts",
      "src/invite.ts",
      "src/mail.ts",
    ])
  })
})

describe("when two sublayers of a ranged ticket split one file of the ticket's diff", () => {
  test("then patch show --layer 1.2 tags each row of the file with the sublayer whose spans hold the row", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const split = inParts(stack, [
      { title: MODEL_TITLE, spans: [{ path: "src/invite.ts", start: 1, end: 3 }, { path: "src/invite.test.ts", start: 1, end: 1 }] },
      { title: MAIL_TITLE, spans: [{ path: "src/mail.ts", start: 1, end: 2 }, { path: "src/invite.test.ts", start: 2, end: 3 }] },
    ])
    await driver.app.runLayersSet(stack.worktree, split)

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1.2"])

    // ASSERT
    const rows = (filesOf(shown.envelope).find((file) => file.path === "src/invite.test.ts")?.hunks ?? [])
      .flatMap((hunk) => hunk.rows)
      .map((row) => ({ new: row.new, layers: row.layers }))
    expect(rows).toEqual([
      { new: 1, layers: [1] },
      { new: 2, layers: [2] },
      { new: 3, layers: [2] },
    ])
  })
})

describe("when the sublayers of a ranged ticket leave out rows of the ticket's diff", () => {
  test("then layers set names those rows in uncovered with the ticket's address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const short = inParts(stack, [MODEL_PART, { title: MAIL_TITLE, spans: [{ path: "src/mail.ts", start: 1, end: 2 }] }])

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, short)

    // ASSERT
    expect(reportOf(written.envelope).uncovered).toEqual([{ path: "src/invite.test.ts", start: 1, end: 3, address: "1" }])
  })
})

describe("when the reviewer sends a comment in a sublayer of a ranged ticket", () => {
  test("then comment take hands the agent the comment with the sublayer's address and the ticket's commit", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    await driver.app.runLayersSet(stack.worktree, inParts(stack))

    // ACT
    await driver.app.runComment({ branch: stack.name, file: "src/mail.ts", start: 2, end: 2, body: "deliver what, exactly", layer: "1.2" })

    // ASSERT
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)
    expect(taken).toMatchObject({ layerAddress: "1.2", ticket: INVITATIONS, layerAt: stack.commits[0] })
  })

  test("then layers show counts the open thread in that sublayer and in no other layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    await driver.app.runLayersSet(stack.worktree, inParts(stack))

    // ACT
    await driver.app.runComment({ branch: stack.name, file: "src/mail.ts", start: 2, end: 2, body: "deliver what, exactly", layer: "1.2" })

    // ASSERT
    const layers = reportOf((await driver.app.runLayersShow(stack.worktree)).envelope).layers
    expect(layers.map((layer) => ({ address: layer.address, open: layer.open }))).toEqual([
      { address: "1.1", open: 0 },
      { address: "1.2", open: 1 },
      { address: "2", open: 0 },
    ])
  })
})

describe("when a sublayer of a ranged ticket names a ref of its own", () => {
  test("then layers set refuses the document as MalformedLayers, naming the sublayer and the ticket", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const twice = inParts(stack, [MODEL_PART, { ...MAIL_PART, ref: stack.commits[0] ?? "" }])

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, twice)

    // ASSERT
    expect(written.code).not.toBe(0)
    const refusal = refusalOf(written.envelope)
    expect(refusal.type).toBe("MalformedLayers")
    expect(refusal.reason).toContain(`layer 1.2, "${MAIL_TITLE}"`)
    expect(refusal.reason).toContain(`layer 1, "${INVITATIONS}"`)
  })
})

describe("when the layer after a ranged ticket starts at another commit than the ticket's ref", () => {
  test("then layers set refuses the stack as StackGap, naming the ticket and the layer after it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const gapped: LayersInput = {
      layers: [
        { title: INVITATIONS, ref: stack.commits[0] ?? "", layers: [MODEL_PART, MAIL_PART] },
        { title: ACCEPT_TITLE, parent: stack.commits[1] ?? "", ref: stack.commits[2] ?? "" },
      ],
    }

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, gapped)

    // ASSERT
    const refusal = refusalOf(written.envelope)
    expect(refusal.type).toBe("StackGap")
    expect(refusal.reason).toContain(`layer 1, "${INVITATIONS}"`)
    expect(refusal.reason).toContain(`layer 2, "${ACCEPT_TITLE}"`)
  })
})
