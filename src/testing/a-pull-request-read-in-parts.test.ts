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
  readonly title: string
  readonly files: ReadonlyArray<string>
  readonly added: number
  readonly removed: number
  readonly unclaimed: boolean
  readonly at?: string
  readonly open?: number
  readonly read?: ReadonlyArray<string>
  readonly done?: boolean
}

type Ticket = {
  readonly address: string
  readonly sublayers: number
  readonly files: ReadonlyArray<string>
  readonly added: number
  readonly covered: number
  readonly key?: string
  readonly at?: string
}

type Named = { readonly address: string; readonly title: string }

type Report = {
  readonly layers: ReadonlyArray<Layer>
  readonly tickets: ReadonlyArray<Ticket>
  readonly uncovered: ReadonlyArray<{ readonly path: string; readonly start: number; readonly end: number; readonly address?: string }>
  readonly moved?: ReadonlyArray<Named & { readonly ref: string; readonly was: string; readonly now: string }>
  readonly stackEnd?: { readonly ref: string; readonly at: string; readonly head: string }
}

type Refusal = { readonly type: string; readonly reason: string; readonly layers?: ReadonlyArray<Named> }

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

const SPLIT_PARTS: ReadonlyArray<LayerInput> = [
  { title: MODEL_TITLE, spans: [{ path: "src/invite.ts", start: 1, end: 3 }, { path: "src/invite.test.ts", start: 1, end: 1 }] },
  { title: MAIL_TITLE, spans: [{ path: "src/mail.ts", start: 1, end: 2 }, { path: "src/invite.test.ts", start: 2, end: 3 }] },
]

const markIn = (driver: TestDriver, worktree: string, layer: string, file: string) =>
  driver.app.run(["file", "review", "--worktree", worktree, "--file", file, "--layer", layer])

const layerAt = (report: Report, address: string): Layer | undefined => report.layers.find((one) => one.address === address)

describe("when a reviewer marks a file read in part 1.1 of a ranged ticket while part 1.2 holds other rows of the file", () => {
  test("then layers show lists the file read in part 1.1 and not in part 1.2", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    await driver.app.runLayersSet(stack.worktree, inParts(stack, SPLIT_PARTS))

    // ACT
    const marked = await markIn(driver, stack.worktree, "1.1", "src/invite.test.ts")

    // ASSERT
    expect(marked.code).toBe(0)
    const report = reportOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(layerAt(report, "1.1")?.read).toContain("src/invite.test.ts")
    expect(layerAt(report, "1.2")?.read ?? []).not.toContain("src/invite.test.ts")
  })

  test("then marking the file in part 1.2 as well lists the file read in both parts", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    await driver.app.runLayersSet(stack.worktree, inParts(stack, SPLIT_PARTS))
    await markIn(driver, stack.worktree, "1.1", "src/invite.test.ts")

    // ACT
    await markIn(driver, stack.worktree, "1.2", "src/invite.test.ts")

    // ASSERT
    const report = reportOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(layerAt(report, "1.1")?.read).toContain("src/invite.test.ts")
    expect(layerAt(report, "1.2")?.read).toContain("src/invite.test.ts")
  })
})

describe("when the parts of a ranged ticket leave a file of the ticket's diff unnamed", () => {
  test("then layers show adds a part inside the ticket, not in any layer, holding the unnamed file", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const short = inParts(stack, [MODEL_PART, { title: MAIL_TITLE, spans: [{ path: "src/mail.ts", start: 1, end: 2 }] }])

    // ACT
    await driver.app.runLayersSet(stack.worktree, short)

    // ASSERT
    const report = reportOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(report.layers.map(({ address, title, files, unclaimed }) => ({ address, title, files, unclaimed }))).toEqual([
      { address: "1.1", title: MODEL_TITLE, files: ["src/invite.ts"], unclaimed: false },
      { address: "1.2", title: MAIL_TITLE, files: ["src/mail.ts"], unclaimed: false },
      { address: "1.3", title: "not in any layer", files: ["src/invite.test.ts"], unclaimed: true },
      { address: "2", title: ACCEPT_TITLE, files: ["src/accept.ts"], unclaimed: false },
    ])
  })

  test("then layers show counts the ticket's named parts in sublayers and leaves the not in any layer part out", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)

    // ACT
    await driver.app.runLayersSet(stack.worktree, inParts(stack, [MODEL_PART, { title: MAIL_TITLE, spans: [{ path: "src/mail.ts", start: 1, end: 2 }] }]))

    // ASSERT
    const [ticket] = reportOf((await driver.app.runLayersShow(stack.worktree)).envelope).tickets
    expect(ticket?.sublayers).toBe(2)
  })

  test("then patch show --layer 1.3 reads the file no part names", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    await driver.app.runLayersSet(stack.worktree, inParts(stack, [MODEL_PART, { title: MAIL_TITLE, spans: [{ path: "src/mail.ts", start: 1, end: 2 }] }]))

    // ACT
    const shown = await driver.app.run(["patch", "show", "--worktree", stack.worktree, "--layer", "1.3"])

    // ASSERT
    expect(shown.code).toBe(0)
    expect(filesOf(shown.envelope).map((file) => file.path)).toEqual(["src/invite.test.ts"])
  })
})

describe("when an agent writes sliced on sublayers that each name a ref of their own", () => {
  test("then layers set ignores sliced and each sublayer reads its own pull request whole", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const asShown = { sliced: true }
    const marked: LayersInput = {
      layers: [
        {
          title: INVITATIONS,
          layers: [
            { title: MODEL_TITLE, ref: stack.commits[0] ?? "", ...asShown },
            { title: ACCEPT_TITLE, ref: stack.commits[1] ?? "", ...asShown },
          ],
        },
      ],
    }

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, marked)

    // ASSERT
    expect(written.code).toBe(0)
    expect(reportOf(written.envelope).layers.map(({ address, files }) => ({ address, files: files.toSorted() }))).toEqual([
      { address: "1.1", files: ["src/invite.test.ts", "src/invite.ts", "src/mail.ts"] },
      { address: "1.2", files: ["src/accept.ts"] },
    ])
  })
})

describe("when the reviewer holds a draft in part 1.2 of a ranged ticket", () => {
  test("then draft list names part 1.2's address on the draft", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    await driver.app.runLayersSet(stack.worktree, inParts(stack))
    const review = ["--repo", driver.repoPath, "--branch", stack.name]

    // ACT
    await driver.app.run(["draft", "add", ...review, "--file", "src/mail.ts", "--start", "2", "--end", "2", "--body", "deliver what", "--layer", "1.2"])

    // ASSERT
    const listed = await driver.app.run(["draft", "list", ...review])
    const drafts = (listed.envelope as { drafts: ReadonlyArray<{ body: string; layerAddress?: string }> }).drafts
    expect(drafts.map(({ body, layerAddress }) => ({ body, layerAddress }))).toEqual([{ body: "deliver what", layerAddress: "1.2" }])
  })
})

const TEST_TITLE = "The test"

const reordered = (stack: CreatedStack): LayersInput =>
  inParts(stack, [
    { title: TEST_TITLE, spans: [{ path: "src/invite.test.ts", start: 1, end: 3 }] },
    MODEL_PART,
    { title: MAIL_TITLE, spans: [{ path: "src/mail.ts", start: 1, end: 2 }] },
  ])

const commentedThenReordered = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack(pullRequests)
  await driver.app.runLayersSet(stack.worktree, inParts(stack))
  await driver.app.runComment({ branch: stack.name, file: "src/mail.ts", start: 2, end: 2, body: "deliver what, exactly", layer: "1.2" })
  return stack
}

describe("when the agent sets the layers again with a new first part after a comment was written in part 1.2", () => {
  test("then layers show counts the open thread in part 1.3, the part that now holds the comment's lines", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await commentedThenReordered(driver)

    // ACT
    await driver.app.runLayersSet(stack.worktree, reordered(stack))

    // ASSERT
    const layers = reportOf((await driver.app.runLayersShow(stack.worktree)).envelope).layers
    expect(layers.map(({ address, open }) => ({ address, open }))).toEqual([
      { address: "1.1", open: 0 },
      { address: "1.2", open: 0 },
      { address: "1.3", open: 1 },
      { address: "2", open: 0 },
    ])
  })

  test("then comment take hands the agent the comment with part 1.3's address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await commentedThenReordered(driver)

    // ACT
    await driver.app.runLayersSet(stack.worktree, reordered(stack))

    // ASSERT
    const [taken] = takenOf((await driver.app.runTake(stack.worktree)).envelope)
    expect(taken).toMatchObject({ layerAddress: "1.3", ticket: INVITATIONS })
  })
})

const LOGO = "assets/logo.png"

const withLogo = async (driver: TestDriver): Promise<CreatedStack> => {
  const stack = await driver.branch.createStack(pullRequests)
  await driver.branch.setBinary(stack, LOGO, 64)
  await driver.branch.commitAll(stack, "Logo")
  await driver.app.runLayersSet(stack.worktree, {
    layers: [
      {
        title: INVITATIONS,
        ref: stack.name,
        layers: [
          MODEL_PART,
          MAIL_PART,
          { title: ACCEPT_TITLE, spans: [{ path: "src/accept.ts", start: 1, end: 2 }] },
          { title: "Decline flow", spans: [{ path: "src/decline.ts", start: 1, end: 2 }] },
        ],
      },
    ],
  })
  return stack
}

describe("when a reviewer marks an added binary file read in the part of a ranged ticket that holds it", () => {
  test("then layers show lists the binary file read and the part done", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await withLogo(driver)

    // ACT
    const marked = await markIn(driver, stack.worktree, "1.5", LOGO)

    // ASSERT
    expect(marked.code).toBe(0)
    const part = layerAt(reportOf((await driver.app.runLayersShow(stack.worktree)).envelope), "1.5")
    expect({ files: part?.files, read: part?.read, done: part?.done }).toEqual({ files: [LOGO], read: [LOGO], done: true })
  })
})

describe("when the agent writes the not in any layer part back into a ranged ticket", () => {
  test("then layers set drops the written part and keeps the rows no part names in a part of its own", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const asShown = { unclaimed: true }
    const remainder: LayerInput = { title: "not in any layer", spans: [{ path: "src/invite.test.ts", start: 1, end: 3 }], ...asShown }
    const short = (parts: ReadonlyArray<LayerInput>) => inParts(stack, [MODEL_PART, { title: MAIL_TITLE, spans: [{ path: "src/mail.ts", start: 1, end: 2 }] }, ...parts])

    // ACT
    await driver.app.runLayersSet(stack.worktree, short([remainder]))

    // ASSERT
    const report = reportOf((await driver.app.runLayersShow(stack.worktree)).envelope)
    expect(report.layers.map(({ address, unclaimed }) => ({ address, unclaimed }))).toEqual([
      { address: "1.1", unclaimed: false },
      { address: "1.2", unclaimed: false },
      { address: "1.3", unclaimed: true },
      { address: "2", unclaimed: false },
    ])
  })
})

describe("when the branch a ranged ticket names moves after the layers were set", () => {
  test("then layers show names the ticket once in moved, by its own address and title", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const whole: LayersInput = {
      layers: [
        {
          title: INVITATIONS,
          ref: stack.name,
          layers: [MODEL_PART, MAIL_PART, { title: ACCEPT_TITLE, spans: [{ path: "src/accept.ts", start: 1, end: 2 }] }],
        },
      ],
    }
    await driver.app.runLayersSet(stack.worktree, whole)
    await driver.branch.changeAndCommit(stack, "src/accept.ts", [...ACCEPT, "export const later = () => {}"], "Later too")
    const now = await driver.branch.getHead(stack)

    // ACT
    const shown = await driver.app.runLayersShow(stack.worktree)

    // ASSERT
    expect(reportOf(shown.envelope).moved).toEqual([
      { address: "1", title: INVITATIONS, ref: stack.name, was: stack.commits[2], now },
    ])
  })
})

describe("when a ranged ticket is the last link of the stack and stops short of the branch head", () => {
  test("then layers show reports stackEnd once, with the ticket's commit and the head's", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const first = stack.commits[0] ?? ""
    const third = stack.commits[2] ?? ""
    await driver.app.runLayersSet(stack.worktree, { layers: [{ title: INVITATIONS, ref: first, layers: [MODEL_PART, MAIL_PART] }] })

    // ACT
    const shown = await driver.app.runLayersShow(stack.worktree)

    // ASSERT
    expect(reportOf(shown.envelope).stackEnd).toEqual({ ref: first, at: first, head: third })
  })
})

describe("when a ranged ticket sits beside a layer that holds code and names no ref", () => {
  test("then layers set refuses the document as MixedLayers, naming only the layer without a ref", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const mixed: LayersInput = {
      layers: [
        { title: INVITATIONS, ref: stack.commits[0] ?? "", layers: [MODEL_PART, MAIL_PART] },
        { title: ACCEPT_TITLE, spans: [{ path: "src/accept.ts", start: 1, end: 2 }] },
      ],
    }

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, mixed)

    // ASSERT
    const refusal = refusalOf(written.envelope)
    expect(refusal.type).toBe("MixedLayers")
    expect(refusal.layers).toEqual([{ address: "2", title: ACCEPT_TITLE }])
  })
})

describe("when a ticket names a parent and no ref", () => {
  test("then layers set refuses the document as MalformedLayers, asking for the ticket's ref", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    const parentOnly: LayersInput = {
      layers: [{ title: INVITATIONS, parent: stack.commits[0] ?? "", layers: [MODEL_PART, MAIL_PART] }],
    }

    // ACT
    const written = await driver.app.runLayersSet(stack.worktree, parentOnly)

    // ASSERT
    const refusal = refusalOf(written.envelope)
    expect(refusal.type).toBe("MalformedLayers")
    expect(refusal.reason).toContain(`layer 1, "${INVITATIONS}", names a parent and no ref`)
  })
})

describe("when layers show reports a ranged ticket", () => {
  test("then the ticket counts the files, lines and covered hunks of its pull request's whole diff, under its ref's key", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await driver.branch.createStack(pullRequests)
    await driver.app.runLayersSet(stack.worktree, inParts(stack))

    // ACT
    const shown = await driver.app.runLayersShow(stack.worktree)

    // ASSERT
    const [ticket] = reportOf(shown.envelope).tickets
    expect({ ...ticket, files: ticket?.files.toSorted() }).toMatchObject({
      address: "1",
      files: ["src/invite.test.ts", "src/invite.ts", "src/mail.ts"],
      added: 8,
      covered: 3,
      key: stack.commits[0],
      at: stack.commits[0],
    })
  })
})
