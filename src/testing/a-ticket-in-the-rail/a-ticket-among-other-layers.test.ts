import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { grown, headerOf, manyParts, paneOf, railRows, reading, tenParts, withoutRoles } from "./fixture.ts"

describe("when the reviewer reads the files no layer claims", () => {
  test("then the header counts the file among the files not in any layer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver, withoutRoles)
    await driver.screen.open({ width: 160, height: 40, review: true })

    // ACT
    await driver.screen.pressKeys(["]", "]", "]", "]"])

    // ASSERT
    const header = headerOf(await driver.screen.getFrame())
    expect(header).toContain("1 of 1 not in any layer")
    expect(header).not.toContain("file 5 of 5")
    expect(header).not.toMatch(/layer \d+ of/)
  })

  test("then marking the last unclaimed file names the file alone, since the unclaimed files have no address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver, withoutRoles)
    await driver.screen.open({ width: 160, height: 40, review: true })
    await driver.screen.pressKeys(["]", "]", "]", "]"])

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(frame).toContain("marked src/roles.ts")
    expect(frame).not.toMatch(/Layer \S+ read/)
  })
})

describe("when a part the reviewer read changes afterwards", () => {
  test("then the part loses its check and the ticket counts one part fewer read", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await reading(driver)
    await driver.screen.open({ width: 160, height: 40, review: true })
    await driver.screen.pressKeys(["]", "m", "]", "m", "]", "m"])
    expect(paneOf(await driver.screen.getFrame())).toContain("✓ Team invitations")

    // ACT
    await driver.branch.setFile(branch, "src/model.ts", ["const model = 1", "const modelChanged = 3"])
    await driver.screen.pressKeys(["r"])

    // ASSERT
    const pane = paneOf(await driver.screen.getFrame())
    expect(pane).toContain("2 Team invitations")
    expect(pane).toContain("2/3 parts")
    expect(pane).toContain("2.1 The model")
  })
})

describe("when a ticket holds ten parts", () => {
  test("then the part titles line up whether the address is 2.9 or 2.10", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create({ files: [grown("src/plumbing.ts", "plumbing"), ...manyParts] })
    await driver.app.runLayersSet(branch.worktree, tenParts)

    // ACT
    await driver.screen.open({ width: 160, height: 60, review: true })

    // ASSERT
    const rows = railRows(await driver.screen.getFrame())
    const ninth = rows.find((row) => row.includes("2.9 ")) ?? ""
    const tenth = rows.find((row) => row.includes("2.10 ")) ?? ""
    expect(tenth).toContain("Step number 10")
    expect(ninth.indexOf("Step number 9")).toBe(tenth.indexOf("Step number 10"))
  })
})

describe("when the branch list shows a branch whose layers hold a ticket", () => {
  test("then the layers column counts the ticket once, as the reading order's top level does", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await reading(driver)

    // ACT
    await driver.screen.open({ width: 160, height: 40 })

    // ASSERT
    const row = (await driver.screen.getFrame()).split("\n").find((line) => line.includes(branch.name)) ?? ""
    expect(row).toContain("3 layers")
  })
})

describe("when the reviewer reports a bug on a branch whose layers hold a ticket", () => {
  test("then the report counts the reading order's top-level layers", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 160, height: 40, review: true })

    // ACT
    await driver.screen.pressCtrl("b")
    await driver.screen.typeText("the ticket reads oddly")
    await driver.screen.pressCtrl("s")

    // ASSERT
    const reports = await driver.agent.listReports()
    expect(reports[0] ?? "").toContain("reading order: 3 layers over 5 spans")
  })
})
