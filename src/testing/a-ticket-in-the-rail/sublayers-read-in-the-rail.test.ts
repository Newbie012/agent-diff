import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { carrying, headerOf, paneOf, reading } from "./fixture.ts"

describe("when a ticket's sublayers are read in the rail", () => {
  test("then the rail lists the ticket by its number with its parts numbered under it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)

    // ACT
    await driver.screen.open({ width: 160, height: 40, review: true })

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
    await driver.screen.open({ width: 160, height: 40, review: true })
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
    await driver.screen.open({ width: 160, height: 40, review: true })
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
    await driver.screen.open({ width: 160, height: 40, review: true })

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const header = headerOf(await driver.screen.getFrame())
    expect(header).toContain("layer 2 of 3 · part 2 of 3  1 of 1 in layer 2.2")
    expect(header).not.toContain("file 3 of 5")
  })

  test("then marking the last file of a part names the part read and the part after it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 160, height: 40, review: true })
    await driver.screen.pressKeys(["]"])

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    expect(await driver.screen.getFrame()).toContain("Layer 2.1 read · next 2.2 The mail")
  })

  test("then marking the last file of the last part names the ticket read and gives the ticket its check", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await reading(driver)
    await driver.screen.open({ width: 160, height: 40, review: true })
    await driver.screen.pressKeys(["]", "m", "]", "m", "]"])

    // ACT
    await driver.screen.pressKeys(["m"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(frame).toContain("Layer 2 read · next 3 Roles")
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
    await driver.screen.open({ width: 160, height: 40, review: true })
    await driver.screen.pressKeys(["]"])

    // ACT
    await driver.screen.pressKeys(["h", "h"])

    // ASSERT
    expect(paneOf(await driver.screen.getFrame())).toMatch(/0\/3 parts · 1\S/)
  })
})
