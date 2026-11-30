import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"
import type { CreatedStack, LayersInput } from "./index.ts"

const MODEL = ["export type Invitation = {", "  readonly email: string", "}"]
const FIRST_TEST = ['test("invites by email", () => {', "  expect(invite(\"a@b.c\")).toBeDefined()", "})"]
const SECOND_TEST = [
  'test("invites by email", () => {',
  "  expect(invite(\"a@b.c\").email).toBe(\"a@b.c\")",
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

type Row = { readonly kind: string; readonly text: string; readonly old?: number; readonly new?: number }

type File = {
  readonly path: string
  readonly status: string
  readonly added: number
  readonly removed: number
  readonly hunks: ReadonlyArray<{ readonly rows: ReadonlyArray<Row> }>
}

type Layer = {
  readonly address: string
  readonly title: string
  readonly files: ReadonlyArray<string>
  readonly added: number
  readonly removed: number
  readonly unclaimed: boolean
  readonly ref?: string
  readonly at?: string
  readonly from?: string
}

type Report = {
  readonly stale: boolean
  readonly layers: ReadonlyArray<Layer>
  readonly uncovered: ReadonlyArray<{ readonly path: string; readonly start: number; readonly end: number; readonly address?: string }>
  readonly stackEnd?: { readonly ref: string; readonly at: string; readonly head: string }
  readonly moved?: ReadonlyArray<{ readonly address: string; readonly title: string; readonly was: string; readonly now: string }>
}

type Refusal = {
  readonly type: string
  readonly reason: string
  readonly layers?: ReadonlyArray<{ readonly address: string; readonly title: string }>
}

const reportOf = (envelope: unknown): Report => (envelope as { layers: Report }).layers

const refusalOf = (envelope: unknown): Refusal => (envelope as { error: Refusal }).error

const filesOf = (envelope: unknown): ReadonlyArray<File> =>
  (envelope as { patch: { files: ReadonlyArray<File> } }).patch.files

const rowsOf = (files: ReadonlyArray<File>, path: string): ReadonlyArray<Pick<Row, "kind" | "text">> =>
  (files.find((file) => file.path === path)?.hunks ?? [])
    .flatMap((hunk) => hunk.rows)
    .map(({ kind, text }) => ({ kind, text }))

const allAdded = (lines: ReadonlyArray<string>) => lines.map((text) => ({ kind: "added", text }))

describe("when an agent writes a stack whose second pull request edits the test the first one added", () => {
  test("then patch show --layer 1.1 reads the test whole, as the first pull request wrote it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    await driver.app.runLayersSet(stack.worktree, stackOf(stack))

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1.1"])

    // ASSERT
    expect(shown.code).toBe(0)
    const files = filesOf(shown.envelope)
    expect(files.map((file) => file.path).toSorted()).toEqual(["src/invite.test.ts", "src/invite.ts"])
    expect(rowsOf(files, "src/invite.test.ts")).toEqual(allAdded(FIRST_TEST))
  })

  test("then patch show --layer 1.2 reads only the edit the second pull request made to the test", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    await driver.app.runLayersSet(stack.worktree, stackOf(stack))

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1.2"])

    // ASSERT
    const files = filesOf(shown.envelope)
    expect(files.map((file) => file.path).toSorted()).toEqual(["src/invite.test.ts", "src/mail.ts"])
    const edited = files.find((file) => file.path === "src/invite.test.ts")
    expect(edited?.status).toBe("changed")
    expect({ added: edited?.added, removed: edited?.removed }).toEqual({ added: 2, removed: 1 })
  })

  test("then layers show counts each ranged layer's files and lines from that layer's own diff", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    await driver.app.runLayersSet(stack.worktree, stackOf(stack))

    // ACT
    const shown = await driver.app.runLayersShow(stack.worktree)

    // ASSERT
    const counted = reportOf(shown.envelope).layers.map((layer) => ({
      address: layer.address,
      files: layer.files.toSorted(),
      added: layer.added,
      removed: layer.removed,
    }))
    expect(counted).toEqual([
      { address: "1.1", files: ["src/invite.test.ts", "src/invite.ts"], added: 6, removed: 0 },
      { address: "1.2", files: ["src/invite.test.ts", "src/mail.ts"], added: 4, removed: 1 },
      { address: "2", files: ["src/accept.ts"], added: 2, removed: 0 },
    ])
  })

  test("then layers show records each ranged layer's ref with the commits its range runs between", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, stackOf(stack))

    // ASSERT
    const ranges = reportOf(written.envelope).layers.map(({ ref, from, at }) => ({ ref, from, at }))
    const [first, second, third] = stack.commits
    expect(ranges.slice(1)).toEqual([
      { ref: second, from: first, at: second },
      { ref: stack.name, from: second, at: third },
    ])
    expect(ranges[0]?.at).toBe(first)
  })

  test("then layers show adds no layer for the lines no layer claims", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    await driver.app.runLayersSet(stack.worktree, stackOf(stack))

    // ACT
    const shown = await driver.app.runLayersShow(stack.worktree)

    // ASSERT
    const report = reportOf(shown.envelope)
    expect(report.layers.map((layer) => layer.address)).toEqual(["1.1", "1.2", "2"])
    expect(report.layers.some((layer) => layer.unclaimed)).toBe(false)
    expect(report.uncovered).toEqual([])
  })

  test("then patch show without a layer still reads the branch's whole diff from base to head", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    await driver.app.runLayersSet(stack.worktree, stackOf(stack))

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree])

    // ASSERT
    const files = filesOf(shown.envelope)
    expect(files.map((file) => file.path).toSorted()).toEqual([
      "src/accept.ts",
      "src/invite.test.ts",
      "src/invite.ts",
      "src/mail.ts",
    ])
    expect(rowsOf(files, "src/invite.test.ts")).toEqual(allAdded(SECOND_TEST))
  })
})

describe("when a ranged layer's spans leave out rows of that layer's diff", () => {
  test("then layers show names those rows in uncovered with the address of the layer they belong to", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    const document = stackOf(stack)
    const spanned: LayersInput = {
      ...document,
      layers: [
        {
          title: INVITATIONS,
          layers: [
            { title: MODEL_TITLE, ref: stack.commits[0] ?? "", spans: [{ path: "src/invite.ts", start: 1, end: 3 }] },
            { title: MAIL_TITLE, ref: stack.commits[1] ?? "" },
          ],
        },
        { title: ACCEPT_TITLE, ref: stack.name },
      ],
    }

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, spanned)

    // ASSERT
    expect(reportOf(written.envelope).uncovered).toEqual([
      { path: "src/invite.test.ts", start: 1, end: 3, address: "1.1" },
    ])
  })
})

describe("when one layer of a document names a ref and another layer holding code does not", () => {
  test("then layers set refuses the document as MixedLayers, naming the layer without a ref", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    const mixed: LayersInput = {
      layers: [
        { title: MODEL_TITLE, ref: stack.commits[0] ?? "" },
        { title: ACCEPT_TITLE, spans: [{ path: "src/accept.ts", start: 1, end: 2 }] },
      ],
    }

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, mixed)

    // ASSERT
    expect(written.code).not.toBe(0)
    const refusal = refusalOf(written.envelope)
    expect(refusal.type).toBe("MixedLayers")
    expect(refusal.layers).toEqual([{ address: "2", title: ACCEPT_TITLE }])
    expect(refusal.reason).toContain(`layer 2, "${ACCEPT_TITLE}"`)
  })
})

describe("when a layer's parent is not the ref of the layer before it", () => {
  test("then layers set refuses the stack as StackGap, naming both layers", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    const gapped: LayersInput = {
      layers: [
        { title: MODEL_TITLE, ref: stack.commits[0] ?? "" },
        { title: ACCEPT_TITLE, parent: stack.commits[1] ?? "", ref: stack.commits[2] ?? "" },
      ],
    }

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, gapped)

    // ASSERT
    const refusal = refusalOf(written.envelope)
    expect(refusal.type).toBe("StackGap")
    expect(refusal.reason).toContain(`layer 1, "${MODEL_TITLE}"`)
    expect(refusal.reason).toContain(`layer 2, "${ACCEPT_TITLE}"`)
  })
})

describe("when a layer names a ref the repository cannot resolve", () => {
  test("then layers set refuses the layer as UnknownRef, naming the layer and the ref", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    const unresolved: LayersInput = {
      layers: [
        { title: MODEL_TITLE, ref: stack.commits[0] ?? "" },
        { title: ACCEPT_TITLE, ref: "no-such-branch" },
      ],
    }

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, unresolved)

    // ASSERT
    const refusal = refusalOf(written.envelope)
    expect(refusal.type).toBe("UnknownRef")
    expect(refusal.reason).toContain(`layer 2, "${ACCEPT_TITLE}"`)
    expect(refusal.reason).toContain("no-such-branch")
  })
})

describe("when the last layer's ref stops short of the branch head", () => {
  test("then layers show reports stackEnd with the last ref's commit and the head's", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    const [first = "", second = "", third = ""] = stack.commits
    const short: LayersInput = {
      layers: [
        { title: MODEL_TITLE, ref: first },
        { title: MAIL_TITLE, ref: second },
      ],
    }
    await driver.app.runLayersSet(stack.worktree, short)

    // ACT
    const shown = await driver.app.runLayersShow(stack.worktree)

    // ASSERT
    const report = reportOf(shown.envelope)
    expect(report.stackEnd).toEqual({ ref: second, at: second, head: third })
    expect(report.stale).toBe(false)
  })
})

describe("when the branch a layer names moves after the layers were set", () => {
  test("then layers show reports the layers stale and names the layer whose ref moved", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(threePullRequests)
    await driver.app.runLayersSet(stack.worktree, stackOf(stack))
    await driver.branch.changeAndCommit(stack, "src/accept.ts", [...ACCEPT, "export const decline = () => {}"], "Decline too")
    const moved = await driver.branch.getHead(stack)

    // ACT
    const shown = await driver.app.runLayersShow(stack.worktree)

    // ASSERT
    const report = reportOf(shown.envelope)
    expect(report.stale).toBe(true)
    expect(report.moved).toEqual([
      { address: "2", title: ACCEPT_TITLE, ref: stack.name, was: stack.commits[2], now: moved },
    ])
  })
})
