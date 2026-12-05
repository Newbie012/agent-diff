import { describe, test } from "@effect/vitest"
import {
  expect,
  goDownALine,
  goUpALine,
  leaveAComment,
  moveToTheOtherPane,
  openTheBranch,
  openWhatTheBranchMovedPast,
  readTheBranchAgain,
  reviewing,
  scenario,
  theAgentRewrites,
  type Review,
} from "./scenario/index.ts"

const five = [
  "const keep = 0",
  "const first = 1",
  "const second = 2",
  "const third = 3",
  "const fourth = 4",
]

const twoComments = scenario({
  name: "a review with a comment on two of the new lines",
  world: { branch: { files: [{ path: "src/api.ts", before: ["const keep = 0"], after: five }] } },
  steps: [
    openTheBranch(),
    goDownALine(2),
    leaveAComment("why second"),
    goUpALine(),
    leaveAComment("why first"),
  ],
})

const under = (rows: ReadonlyArray<string>, code: string): string => {
  const at = rows.findIndex((row) => row.includes(code))
  if (at === -1) return ""
  return (rows[at + 2] ?? "").replace(/^[^│]*│/, "").replace("»", "").trim()
}

const afterTheAgent = async (
  lines: ReadonlyArray<string>,
  message: string,
): Promise<Review> => {
  const review = await reviewing(twoComments)
  await review.andThen(
    theAgentRewrites({ file: "src/api.ts", lines, message }),
    readTheBranchAgain(),
  )
  return review
}

describe("when the agent adds lines above and between two commented lines", () => {
  test("then each comment shows under the code it was written against", async () => {
    // ARRANGE
    await using review = await afterTheAgent(
      [
        "const added = 9",
        "const keep = 0",
        "const first = 1",
        "const between = 8",
        "const second = 2",
        "const third = 3",
        "const fourth = 4",
      ],
      "lines above and between",
    )

    // ACT
    const seen = await review.sees()

    // ASSERT
    const rows = await seen.diff()
    expect(under(rows, "const first = 1")).toBe("why first")
    expect(under(rows, "const second = 2")).toBe("why second")
  })
})

const handler = [
  "export const world = {}",
  "  seed: (driver, network) => {",
  "    network.delay('/api/tree', 1000)",
  "  },",
]

const onTheSeed = scenario({
  name: "a review with a comment on a line the agent then edits",
  world: {
    branch: { files: [{ path: "src/api.ts", before: ["export const world = {}"], after: handler }] },
  },
  steps: [openTheBranch(), goDownALine(), leaveAComment("take the world object")],
})

describe("when the agent edits the line a comment was written against", () => {
  test("then the comment follows the line into its new wording", async () => {
    // ARRANGE
    await using review = await reviewing(onTheSeed)
    await review.andThen(
      theAgentRewrites({
        file: "src/api.ts",
        lines: [
          "export const world = {}",
          "  seed: ({ driver, network }) => {",
          "    network.delay('/api/tree', 1000)",
          "  },",
        ],
        message: "the seed takes the world",
      }),
      readTheBranchAgain(),
    )

    // ACT
    const seen = await review.sees()

    // ASSERT
    const rows = await seen.diff()
    expect(under(rows, "seed: ({ driver, network }) => {")).toBe("take the world object")
  })
})

const titled = [
  'describe("when the reviewer opens a branch", () => {',
  '  test("then it works", async () => {',
  "    expect(opened).toBe(true)",
  "  })",
  "})",
]

const onTheTitle = scenario({
  name: "a review with a comment on a test title the agent then rewrites",
  world: {
    branch: { files: [{ path: "src/api.test.ts", before: [titled[0] ?? ""], after: titled }] },
  },
  steps: [openTheBranch(), goDownALine(), leaveAComment("name what the pane shows")],
})

describe("when the agent rewrites the test title a comment was written against", () => {
  test("then the comment shows under the new test title", async () => {
    // ARRANGE
    await using review = await reviewing(onTheTitle)
    await review.andThen(
      theAgentRewrites({
        file: "src/api.test.ts",
        lines: titled.map((line) =>
          line.includes("then it works") ? '  test("then the files pane lists the changed file", async () => {' : line,
        ),
        message: "the title names the pane",
      }),
      readTheBranchAgain(),
    )

    // ACT
    const seen = await review.sees()

    // ASSERT
    const rows = await seen.diff()
    expect(under(rows, "then the files pane lists the changed file")).toBe("name what the pane shows")
  })
})

describe("when the agent edits a commented line and adds a line above it in one change", () => {
  test("then the comment shows under the edited line, not under the added line", async () => {
    // ARRANGE
    await using review = await afterTheAgent(
      [
        "const keep = 0",
        "const first = 1",
        "type SomethingElseEntirely = string",
        "const second = 22",
        "const third = 3",
        "const fourth = 4",
      ],
      "a line added and the next edited",
    )

    // ACT
    const seen = await review.sees()

    // ASSERT
    const rows = await seen.diff()
    expect(under(rows, "const second = 22")).toBe("why second")
  })
})

const replacedByTwo = [
  "const keep = 0",
  "type SomethingElseEntirely = string",
  "type AnotherThingAltogether = number",
  "const second = 2",
  "const third = 3",
  "const fourth = 4",
]

describe("when the agent replaces a commented line with two lines unlike it", () => {
  test("then no comment is drawn against the lines that took the commented line's place", async () => {
    // ARRANGE
    await using review = await afterTheAgent(["const added = 9", ...replacedByTwo], "a line replaced by two")

    // ACT
    const seen = await review.sees()

    // ASSERT
    expect((await seen.diff()).join(" ")).not.toContain("why first")
    expect(under(await seen.diff(), "const second = 2")).toBe("why second")
  })

  test("then the review panel says the comment is not in the diff", async () => {
    // ARRANGE
    await using review = await afterTheAgent(replacedByTwo, "a line replaced by two")

    // ACT
    await review.andThen(moveToTheOtherPane(), goDownALine(), openWhatTheBranchMovedPast())
    const seen = await review.sees()

    // ASSERT
    const rows = await seen.reviewPanel()
    const at = rows.findIndex((row) => row.includes("not in the diff"))
    expect(rows[at + 1]).toContain("why first")
  })
})
