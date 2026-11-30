import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"
import type { LayersInput } from "./index.ts"

const keep = (count: number): ReadonlyArray<string> =>
  Array.from({ length: count }, (_, at) => `const keep${at + 1} = ${at + 1}`)

const thirty = keep(30)

const headerThenDeletion = {
  files: [
    {
      path: "src/tall.ts",
      before: thirty,
      after: [
        ...thirty.slice(0, 2),
        "const head1 = 'one'",
        "const head2 = 'two'",
        "const head3 = 'three'",
        "const head4 = 'four'",
        ...thirty.slice(2, 19),
        ...thirty.slice(21),
      ],
    },
  ],
}

const header = { title: "Add the header", spans: [{ path: "src/tall.ts", start: 3, end: 6 }] }

const middle = { title: "Read the middle", spans: [{ path: "src/tall.ts", start: 15, end: 21 }] }

const aroundDeletion = {
  title: "Drop the two lines after keep19",
  spans: [{ path: "src/tall.ts", start: 22, end: 26 }],
}

const forty = keep(40)

const insertedThenRemoved = {
  files: [
    {
      path: "src/tall.ts",
      before: forty,
      after: [
        ...forty.slice(0, 2),
        ...Array.from({ length: 12 }, (_, at) => `const fresh${at + 1} = ${at + 1}`),
        ...forty.slice(2, 11),
        ...forty.slice(14),
      ],
    },
  ],
}

const freshLines = {
  title: "Add twelve fresh lines",
  spans: [{ path: "src/tall.ts", start: 3, end: 14 }],
}

const oldLines = {
  title: "Drop keep12 to keep14",
  spans: [{ path: "src/tall.ts", start: 12, end: 14, side: "old" as const }],
}

const twoFiles = {
  files: [
    { path: "src/kept.ts", before: ["const kept = 1"], after: ["const kept = 1", "const added = 2"] },
    { path: "src/trimmed.ts", before: keep(10), after: [...keep(10).slice(0, 4), ...keep(10).slice(5)] },
  ],
}

type Counted = { readonly title: string; readonly added: number; readonly removed: number }

type Report = {
  readonly uncovered: ReadonlyArray<unknown>
  readonly layers: ReadonlyArray<Counted & { readonly spans: ReadonlyArray<unknown> }>
}

const reportOf = (envelope: unknown): Report => (envelope as { layers: Report }).layers

const countsOf = (envelope: unknown): ReadonlyArray<Counted> =>
  reportOf(envelope).layers.map(({ title, added, removed }) => ({ title, added, removed }))

describe("when a layer holds the code around a deletion", () => {
  test("then the removed lines count in that layer and not in the layer that owns their old line numbers", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(headerThenDeletion)
    const layers: LayersInput = { summary: "A header and a deletion", layers: [header, middle, aroundDeletion] }

    // ACT
    const written = await driver.app.runLayersSet(branch.worktree, layers)

    // ASSERT
    expect(written.code).toBe(0)
    expect(countsOf(written.envelope)).toEqual([
      { title: header.title, added: 4, removed: 0 },
      { title: middle.title, added: 0, removed: 0 },
      { title: aroundDeletion.title, added: 0, removed: 2 },
    ])
    expect(reportOf(written.envelope).uncovered).toEqual([])
  })

  test("then the reviewer reads the removed lines in that layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(headerThenDeletion)
    await driver.app.runLayersSet(branch.worktree, {
      summary: "A header and a deletion",
      layers: [header, aroundDeletion, middle],
    })
    await driver.screen.open({ width: 150, height: 40, review: true })

    // ACT
    await driver.screen.pressKeys(["]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(frame).toContain("const keep20 = 20")
    expect(frame).not.toContain("layer 3 explains")
  })
})

describe("when a span says side old", () => {
  test("then the span holds the removed lines by their old numbers and none of the added lines at the same numbers", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(insertedThenRemoved)
    const layers: LayersInput = { summary: "Twelve in, three out", layers: [freshLines, oldLines] }

    // ACT
    const written = await driver.app.runLayersSet(branch.worktree, layers)

    // ASSERT
    expect(written.code).toBe(0)
    expect(countsOf(written.envelope)).toEqual([
      { title: freshLines.title, added: 12, removed: 0 },
      { title: oldLines.title, added: 0, removed: 3 },
    ])
    expect(reportOf(written.envelope).uncovered).toEqual([])
  })

  test("then layers show gives the span back with its side", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(insertedThenRemoved)
    await driver.app.runLayersSet(branch.worktree, { summary: "Twelve in, three out", layers: [freshLines, oldLines] })

    // ACT
    const shown = await driver.app.runLayersShow(branch.worktree)

    // ASSERT
    expect(reportOf(shown.envelope).layers.map((layer) => layer.spans)).toEqual([
      [{ path: "src/tall.ts", start: 3, end: 14 }],
      [{ path: "src/tall.ts", start: 12, end: 14, side: "old" }],
    ])
  })
})

describe("when a removed line is in no layer", () => {
  test("then uncovered names the removed line by its old line number with side old", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(twoFiles)
    const layers: LayersInput = {
      summary: "Only the added line",
      layers: [{ title: "Add a line", spans: [{ path: "src/kept.ts", start: 2, end: 2 }] }],
    }

    // ACT
    const written = await driver.app.runLayersSet(branch.worktree, layers)

    // ASSERT
    expect(reportOf(written.envelope).uncovered).toEqual([{ path: "src/trimmed.ts", start: 5, end: 5, side: "old" }])
  })
})
