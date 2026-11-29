import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"
import type { LayersInput } from "./index.ts"

const grown = (path: string, name: string) => ({
  path,
  before: [`const ${name} = 1`],
  after: [`const ${name} = 1`, `const ${name}Added = 2`],
})

const fiveFiles = {
  files: [
    grown("src/plumbing.ts", "plumbing"),
    grown("src/model.ts", "model"),
    grown("src/mail.ts", "mail"),
    grown("src/accept.ts", "accept"),
    grown("src/roles.ts", "roles"),
  ],
}

const whole = (path: string) => [{ path, start: 1, end: 2 }]

const nested: LayersInput = {
  summary: "Invitations in three parts",
  layers: [
    { title: "Shared plumbing", spans: whole("src/plumbing.ts") },
    {
      title: "Team invitations",
      note: "An owner invites a teammate by email.",
      layers: [
        { title: "The model", spans: whole("src/model.ts") },
        { title: "The mail", spans: whole("src/mail.ts") },
        { title: "The accept flow", spans: whole("src/accept.ts") },
      ],
    },
    { title: "Roles", spans: whole("src/roles.ts") },
  ],
}

const railRows = (frame: string): ReadonlyArray<string> =>
  frame
    .split("\n")
    .slice(1)
    .map((line) => (line.split("│")[1] ?? "").trimEnd())

const paneOf = (frame: string): string => railRows(frame).join("\n")

const carrying = (frame: string): string =>
  railRows(frame)
    .filter((row) => row.includes("▎"))
    .join("\n")

const headerOf = (frame: string): string => frame.split("\n")[0] ?? ""

const footerOf = (frame: string): string => frame.split("\n").findLast((line) => line.trim().length > 0) ?? ""

const reading = async (driver: TestDriver, layers: LayersInput = nested) => {
  const branch = await driver.branch.create(fiveFiles)
  await driver.app.runLayersSet(branch.worktree, layers)
  return branch
}

describe("when a ticket's sublayers are read in the rail", () => {
  test("then the rail lists the ticket by its number with its parts numbered under it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)

    // ACT
    await driver.screen.open({ width: 120, height: 40, review: true })

    // ASSERT
    const pane = paneOf(await driver.screen.getFrame())
    expect(pane).toContain("2 Team invitations")
    expect(pane).toContain("3 files · +3 · 0/3 parts")
    expect(pane).toContain("2.1 The model")
    expect(pane).toContain("2.2 The mail")
    expect(pane).toContain("2.3 The accept flow")
    expect(pane).toContain("3 Roles")
    expect(pane).not.toContain("5 Roles")
    expect(pane.indexOf("2.1 The model")).toBeGreaterThan(pane.indexOf("2 Team invitations"))
  })

  test("then the ticket folds shut on the second press of the closing key and holds the cursor on its title", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 120, height: 40, review: true })
    await driver.screen.pressKeys(["]"])

    // ACT
    await driver.screen.pressKeys(["h", "h"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(paneOf(frame)).not.toContain("2.1 The model")
    expect(carrying(frame)).toContain("Team invitations")
  })

  test("then the ticket opens again on the opening key and shows its parts", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 120, height: 40, review: true })
    await driver.screen.pressKeys(["]", "h", "h"])

    // ACT
    await driver.screen.pressKeys(["l"])

    // ASSERT
    expect(paneOf(await driver.screen.getFrame())).toContain("2.1 The model")
  })

  test("then the header names the layer and the part the reviewer stands in", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 140, height: 40, review: true })

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const header = headerOf(await driver.screen.getFrame())
    expect(header).toContain("layer 2 of 3 · part 2 of 3")
    expect(header).toContain("1 of 1 in layer 2.2")
  })

  test("then marking the last file of a part names the part read and the part after it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 140, height: 40, review: true })
    await driver.screen.pressKeys(["]"])

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    expect(footerOf(await driver.screen.getFrame())).toContain("Layer 2.1 read · next 2.2 The mail")
  })

  test("then marking the last file of the last part names the ticket read and gives the ticket its check", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 140, height: 40, review: true })
    await driver.screen.pressKeys(["]", "m", "]", "m", "]"])

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(footerOf(frame)).toContain("Layer 2 read · next 3 Roles")
    expect(paneOf(frame)).toContain("✓ Team invitations")
    expect(paneOf(frame)).toContain("3/3 parts")
  })
})

describe("when a ticket folded shut holds an open comment", () => {
  test("then the ticket's count line shows the open comment its parts hold", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await reading(driver)
    await driver.app.runComment({ branch: branch.name, file: "src/mail.ts", start: 2, end: 2, body: "name the queue" })
    await driver.screen.open({ width: 120, height: 40, review: true })
    await driver.screen.pressKeys(["]"])

    // ACT
    await driver.screen.pressKeys(["h", "h"])

    // ASSERT
    expect(paneOf(await driver.screen.getFrame())).toMatch(/0\/3 parts · 1\S/)
  })
})

const LONG_BEFORE = Array.from({ length: 30 }, (_, at) => `const kept${at + 1} = ${at + 1}`)

const LONG_RUN = Array.from({ length: 8 }, (_, at) => `const theirs${at + 1} = 'theirs'`)

const LONG_AFTER = [...LONG_BEFORE.slice(0, 5), "const ours = 'ours'", ...LONG_RUN, ...LONG_BEFORE.slice(5)]

const twoPartsOfOneHunk: LayersInput = {
  summary: "One line, then eight another part explains",
  layers: [
    {
      title: "The long file",
      layers: [
        { title: "Our line", spans: [{ path: "src/long.ts", start: 6, end: 6 }] },
        { title: "Their eight lines", spans: [{ path: "src/long.ts", start: 7, end: 14 }] },
      ],
    },
  ],
}

describe("when another part claims eight lines in a row inside the hunk a part shows", () => {
  test("then the folded run names the other part by its address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({
      files: [{ path: "src/long.ts", before: LONG_BEFORE, after: LONG_AFTER }],
    })
    await driver.app.runLayersSet(branch.worktree, twoPartsOfOneHunk)

    // ACT
    await driver.screen.open({ width: 150, height: 30, review: true })

    // ASSERT
    expect(await driver.screen.getFrame()).toContain("8 changed lines · layer 1.2 explains them")
  })
})
