import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"
import type { LayersInput } from "./index.ts"

const grown = (path: string, name: string, added: number) => ({
  path,
  before: [`const ${name} = 1`],
  after: [`const ${name} = 1`, ...Array.from({ length: added }, (_, at) => `const ${name}${at + 2} = ${at + 2}`)],
})

const fiveFiles = {
  files: [
    grown("src/plumbing.ts", "plumbing", 1),
    grown("src/model.ts", "model", 1),
    grown("src/mail.ts", "mail", 2),
    grown("src/accept.ts", "accept", 1),
    grown("src/roles.ts", "roles", 1),
  ],
}

const whole = (path: string) => [{ path, start: 1, end: 9 }]

const TICKET = "Team invitations"
const MODEL = "Invitation model and migration"
const MAIL = "Send and resend the email"
const ACCEPT = "Accept flow in the web app"

const invitations = {
  title: TICKET,
  note: "An owner invites a teammate by email, and the teammate joins from the link.",
  layers: [
    { title: MODEL, note: "The record every later part leans on.", spans: whole("src/model.ts") },
    { title: MAIL, spans: whole("src/mail.ts") },
    { title: ACCEPT, spans: whole("src/accept.ts") },
  ],
}

const nested: LayersInput = {
  summary: "Team invitations end to end, then roles.",
  layers: [
    { title: "Shared plumbing", spans: whole("src/plumbing.ts") },
    invitations,
    { title: "Roles and permissions", spans: whole("src/roles.ts") },
  ],
}

const flat: LayersInput = {
  summary: nested.summary ?? "",
  layers: [
    { title: "Shared plumbing", spans: whole("src/plumbing.ts") },
    ...invitations.layers,
    { title: "Roles and permissions", spans: whole("src/roles.ts") },
  ],
}

type Layer = {
  readonly title: string
  readonly address: string
  readonly ticket?: number
  readonly sublayer?: number
  readonly files: ReadonlyArray<string>
  readonly added: number
  readonly done?: boolean
  readonly unclaimed?: boolean
}

type Ticket = {
  readonly number: number
  readonly address: string
  readonly title: string
  readonly note: string
  readonly layers: ReadonlyArray<number>
  readonly files: ReadonlyArray<string>
  readonly added: number
  readonly removed: number
  readonly covered: number
  readonly sublayers: number
  readonly sublayersDone?: number
  readonly done?: boolean
}

type Report = {
  readonly covered: number
  readonly total: number
  readonly uncovered: ReadonlyArray<unknown>
  readonly topLevel: number
  readonly layers: ReadonlyArray<Layer>
  readonly tickets: ReadonlyArray<Ticket>
}

const reportOf = (envelope: unknown): Report => (envelope as { layers: Report }).layers

const reasonOf = (envelope: unknown): string =>
  (envelope as { error?: { reason?: string } }).error?.reason ?? ""

describe("when an agent writes a layer that holds three sublayers", () => {
  test("then layers set lists the sublayers in reading order where their ticket stood", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)

    // ACT
    const written = await driver.app.runLayersSet(branch.worktree, nested)

    // ASSERT
    expect(written.code).toBe(0)
    const report = reportOf(written.envelope)
    expect(report.layers.map((layer) => layer.title)).toEqual([
      "Shared plumbing",
      MODEL,
      MAIL,
      ACCEPT,
      "Roles and permissions",
    ])
    expect(report.layers.map((layer) => layer.address)).toEqual(["1", "2.1", "2.2", "2.3", "3"])
  })

  test("then each sublayer names its ticket and its place under that ticket", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    await driver.app.runLayersSet(branch.worktree, nested)

    // ACT
    const shown = await driver.app.runLayersShow(branch.worktree)

    // ASSERT
    const placed = reportOf(shown.envelope).layers.map(({ ticket, sublayer }) => ({ ticket, sublayer }))
    expect(placed).toEqual([
      { ticket: undefined, sublayer: undefined },
      { ticket: 2, sublayer: 1 },
      { ticket: 2, sublayer: 2 },
      { ticket: 2, sublayer: 3 },
      { ticket: undefined, sublayer: undefined },
    ])
  })

  test("then layers show lists the ticket with its title, its note and the positions of its sublayers", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    await driver.app.runLayersSet(branch.worktree, nested)

    // ACT
    const shown = await driver.app.runLayersShow(branch.worktree)

    // ASSERT
    const report = reportOf(shown.envelope)
    expect(report.topLevel).toBe(3)
    expect(report.tickets).toHaveLength(1)
    expect(report.tickets[0]).toMatchObject({
      number: 2,
      address: "2",
      title: TICKET,
      note: invitations.note,
      layers: [2, 3, 4],
      sublayers: 3,
    })
  })

  test("then the ticket counts the files and the lines of its sublayers together", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)

    // ACT
    const written = await driver.app.runLayersSet(branch.worktree, nested)

    // ASSERT
    expect(reportOf(written.envelope).tickets[0]).toMatchObject({
      files: ["src/model.ts", "src/mail.ts", "src/accept.ts"],
      added: 4,
      removed: 0,
      covered: 3,
    })
  })

  test("then the nested layers cover the diff as the same spans written flat do", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    const { covered, total, uncovered } = reportOf((await driver.app.runLayersSet(branch.worktree, flat)).envelope)

    // ACT
    const written = await driver.app.runLayersSet(branch.worktree, nested)

    // ASSERT
    expect(reportOf(written.envelope)).toMatchObject({ covered, total, uncovered })
    expect(reportOf(written.envelope).covered).toBe(5)
  })
})

describe("when an agent writes layers with no sublayers", () => {
  test("then layers set numbers the layers from 1 and lists no ticket", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)

    // ACT
    const written = await driver.app.runLayersSet(branch.worktree, flat)

    // ASSERT
    const report = reportOf(written.envelope)
    expect(report.layers.map((layer) => layer.address)).toEqual(["1", "2", "3", "4", "5"])
    expect(report.tickets).toEqual([])
    expect(report.topLevel).toBe(5)
  })
})

describe("when an agent nests layers in a way adiff cannot read", () => {
  test("then a ticket with one sublayer is refused and told to add a second or write a plain layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    const lonely = { title: TICKET, layers: [{ title: MODEL, spans: whole("src/model.ts") }] }

    // ACT
    const refused = await driver.app.runLayersSet(branch.worktree, { layers: [lonely] })

    // ASSERT
    expect(refused.code).toBe(2)
    expect(refused.envelope).toMatchObject({ ok: false, error: { type: "MalformedLayers" } })
    expect(reasonOf(refused.envelope)).toBe(
      `layer 1, "${TICKET}", holds one sublayer, and a layer that holds sublayers needs two or more. Give it a second sublayer, or write it as a plain layer with its own spans.`,
    )
  })

  test("then a sublayer that holds layers is refused and told to list them under its ticket", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    const deep = {
      title: TICKET,
      layers: [
        { title: MODEL, spans: whole("src/model.ts") },
        { title: MAIL, layers: [{ title: ACCEPT, spans: whole("src/accept.ts") }] },
      ],
    }

    // ACT
    const refused = await driver.app.runLayersSet(branch.worktree, { layers: [deep] })

    // ASSERT
    expect(refused.code).toBe(2)
    expect(reasonOf(refused.envelope)).toBe(
      `layer 1.2, "${MAIL}", holds layers of its own, and sublayers nest one level deep. List them under layer 1, beside it.`,
    )
  })

  test("then a ticket that carries spans is refused and told to move them into a sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    const both = { ...invitations, spans: whole("src/plumbing.ts") }

    // ACT
    const refused = await driver.app.runLayersSet(branch.worktree, { layers: [both] })

    // ASSERT
    expect(refused.code).toBe(2)
    expect(reasonOf(refused.envelope)).toBe(
      `layer 1, "${TICKET}", holds sublayers and code of its own, and a layer that holds sublayers keeps its code in them. Move its spans and blocks into a sublayer.`,
    )
  })
})

describe("when an agent writes a plain layer with an empty list of sublayers beside its spans", () => {
  test("then layers set reads the layer as a plain layer and lists no ticket", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    const emptied: LayersInput = {
      layers: [
        { title: "Shared plumbing", spans: whole("src/plumbing.ts"), layers: [] },
        { title: MODEL, spans: whole("src/model.ts"), layers: [] },
        { title: MAIL, spans: whole("src/mail.ts"), layers: [] },
        { title: ACCEPT, spans: whole("src/accept.ts"), layers: [] },
        { title: "Roles and permissions", spans: whole("src/roles.ts"), layers: [] },
      ],
    }

    // ACT
    const written = await driver.app.runLayersSet(branch.worktree, emptied)

    // ASSERT
    expect(written.code).toBe(0)
    expect(reportOf(written.envelope).tickets).toEqual([])
    expect(reportOf(written.envelope).layers.map((layer) => layer.address)).toEqual(["1", "2", "3", "4", "5"])
  })
})

describe("when a ticket's layers leave lines of the diff in no layer", () => {
  test("then the not in any layer layer takes the address after the last ticket, and topLevel leaves it out", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    const short: LayersInput = { layers: [{ title: "Shared plumbing", spans: whole("src/plumbing.ts") }, invitations] }

    // ACT
    const written = await driver.app.runLayersSet(branch.worktree, short)

    // ASSERT
    const report = reportOf(written.envelope)
    expect(report.topLevel).toBe(2)
    expect(report.layers.map((layer) => layer.address)).toEqual(["1", "2.1", "2.2", "2.3", "3"])
    expect(report.layers.at(-1)).toMatchObject({ unclaimed: true, files: ["src/roles.ts"] })
  })
})

const lines = (from: number, to: number): ReadonlyArray<string> =>
  Array.from({ length: to - from + 1 }, (_, at) => `  const step${from + at} = ${from + at}`)

const RUN = "src/run.ts"

const oneFile = {
  files: [
    {
      path: RUN,
      before: ["export const run = () => {", ...lines(2, 40), "}"],
      after: [
        "export const run = () => {",
        ...lines(2, 9),
        "  const one = 'first'",
        ...lines(11, 19),
        "  const two = 'second'",
        ...lines(21, 29),
        "  const three = 'third'",
        ...lines(31, 40),
        "}",
      ],
    },
  ],
}

const at = (line: number) => [{ path: RUN, start: line, end: line }]

const steps: LayersInput = {
  summary: "One file, a ticket of two sublayers and a plain layer",
  layers: [
    {
      title: "The run, in two steps",
      layers: [
        { title: "The first step", spans: at(10) },
        { title: "The second step", spans: at(20) },
      ],
    },
    { title: "The third step", spans: at(30) },
  ],
}

const markIn = (driver: TestDriver, worktree: string, layer: string) =>
  driver.app.run(["file", "review", "--worktree", worktree, "--file", RUN, "--layer", layer])

describe("when a reviewer marks a file read in one sublayer of a ticket", () => {
  test("then file review marks the file read in that sublayer and in no other layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, steps)

    // ACT
    const marked = await markIn(driver, branch.worktree, "1.2")

    // ASSERT
    expect(marked.code).toBe(0)
    expect(reportOf(marked.envelope).layers.map(({ address, done }) => ({ address, done }))).toEqual([
      { address: "1.1", done: false },
      { address: "1.2", done: true },
      { address: "2", done: false },
    ])
  })

  test("then the ticket counts one sublayer done of its two", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, steps)

    // ACT
    const marked = await markIn(driver, branch.worktree, "1.2")

    // ASSERT
    expect(reportOf(marked.envelope).tickets[0]).toMatchObject({ sublayers: 2, sublayersDone: 1, done: false })
  })

  test("then the ticket is done once the file is read in every sublayer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, steps)
    await markIn(driver, branch.worktree, "1.2")

    // ACT
    const marked = await markIn(driver, branch.worktree, "1.1")

    // ASSERT
    expect(reportOf(marked.envelope).tickets[0]).toMatchObject({ sublayersDone: 2, done: true })
  })

  test("then a whole number after the ticket names the plain layer that follows the ticket", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, steps)

    // ACT
    const marked = await markIn(driver, branch.worktree, "2")

    // ASSERT
    expect(reportOf(marked.envelope).layers.map(({ address, done }) => ({ address, done }))).toEqual([
      { address: "1.1", done: false },
      { address: "1.2", done: false },
      { address: "2", done: true },
    ])
  })
})

describe("when a reviewer marks a file read in a layer that file review cannot use", () => {
  test("then a ticket's number is refused and file review lists the ticket's sublayers", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, steps)

    // ACT
    const refused = await markIn(driver, branch.worktree, "1")

    // ASSERT
    expect(refused.code).toBe(2)
    expect(refused.envelope).toMatchObject({
      ok: false,
      error: {
        type: "LayerIsTicket",
        layer: "1",
        title: "The run, in two steps",
        sublayers: [
          { address: "1.1", title: "The first step" },
          { address: "1.2", title: "The second step" },
        ],
      },
    })
  })

  test("then an address no layer carries is refused and file review lists the addresses that exist", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, steps)

    // ACT
    const refused = await markIn(driver, branch.worktree, "1.3")

    // ASSERT
    expect(refused.code).toBe(3)
    expect(refused.envelope).toMatchObject({
      ok: false,
      error: { type: "UnknownLayer", layer: "1.3", addresses: ["1.1", "1.2", "2"] },
    })
  })

  test("then a layer given as a word is refused as a bad option", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.app.runLayersSet(branch.worktree, steps)

    // ACT
    const refused = await markIn(driver, branch.worktree, "second")

    // ASSERT
    expect(refused.code).toBe(2)
    expect(refused.envelope).toMatchObject({ ok: false, error: { type: "BadOption", option: "layer", given: "second" } })
  })
})

type Handed = {
  readonly body: string
  readonly layer?: string
  readonly layerAddress?: string
  readonly ticket?: string
}

const handedOf = (envelope: unknown): ReadonlyArray<Handed> =>
  (envelope as { comments: ReadonlyArray<Handed> }).comments

describe("when the agent takes a comment on code a sublayer explains", () => {
  test("then the comment names the sublayer, its address and its ticket", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    await driver.app.runLayersSet(branch.worktree, nested)
    await driver.app.runComment({ branch: branch.name, file: "src/mail.ts", start: 2, end: 2, body: "queue this" })

    // ACT
    const taken = await driver.app.runTake(branch.worktree)

    // ASSERT
    expect(handedOf(taken.envelope)[0]).toMatchObject({
      body: "queue this",
      layer: MAIL,
      layerAddress: "2.2",
      ticket: TICKET,
    })
  })

  test("then a comment on a plain layer's code names that layer's address and no ticket", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(fiveFiles)
    await driver.app.runLayersSet(branch.worktree, nested)
    await driver.app.runComment({ branch: branch.name, file: "src/roles.ts", start: 2, end: 2, body: "name the role" })

    // ACT
    const taken = await driver.app.runTake(branch.worktree)

    // ASSERT
    const [handed] = handedOf(taken.envelope)
    expect(handed?.layerAddress).toBe("3")
    expect(handed?.ticket).toBeUndefined()
  })
})
