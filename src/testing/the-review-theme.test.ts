import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

describe("when an agent adjusts the page's theme", () => {
  test("then the page and the agent see the same fonts, colours and spacing", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.open()
    const page = driver.app.serve()
    const values = { preset: "light", "light-background": "#123456", "code-font": "Fira Code", density: 90 }

    // ACT
    const applied = await client.call("theme_apply", { file: values })
    const changed = await page.ask(["theme", "set", "--name", "code-size", "--value", "17"])
    const read = await client.call("theme_show")
    const reset = await client.call("theme_reset", { name: "density" })

    // ASSERT
    expect(applied.structured).toMatchObject({ ok: true, theme: { values } })
    expect(changed.answer).toMatchObject({ theme: { values: { ...values, "code-size": 17 } } })
    expect(read.structured).toEqual(changed.answer)
    expect(reset.structured).toMatchObject({ theme: { values: { "code-size": 17 } } })
    expect(reset.structured["theme"]).not.toHaveProperty("values.density")
    expect((await client.call("theme_fonts")).structured["fonts"]).toContain("Geist Mono")
  })

  test("then an open page hears a theme change made outside the page", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = driver.app.serve()
    const watch = await page.watch(["theme"])

    // ACT
    const heard = page.changeOn(watch.id)
    await driver.app.run(["theme", "set", "--name", "code-font", "--value", "Menlo"])

    // ASSERT
    expect(await heard).toMatchObject({ event: "changed", what: ["theme"] })
  })

  test("then a bad colour leaves every saved theme setting alone", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = driver.app.serve()
    const saved = await page.ask(["theme", "set", "--name", "rounding", "--value", "0"])

    // ACT
    const refused = await page.ask(["theme", "set", "--name", "warm-background", "--value", "url(example)"])
    const read = await page.ask(["theme", "show"])

    // ASSERT
    expect(refused).toMatchObject({ exit: 2, answer: { error: { type: "InvalidTheme", name: "warm-background" } } })
    expect(read.answer).toEqual(saved.answer)
    expect(read.answer).toMatchObject({ theme: { values: { rounding: 0 } } })
  })

  test("then a reset keeps an older browser from bringing the old theme back", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.open()
    await client.call("theme_set", { name: "preset", value: "black" })

    // ACT
    const reset = await driver.app.run(["theme", "reset"])
    const imported = await client.call("theme_apply", { file: { preset: "light" }, "if-missing": true })

    // ASSERT
    expect(reset.envelope).toMatchObject({ ok: true, theme: { configured: true, values: {} } })
    expect(imported.structured).toEqual(reset.envelope)
  })
})
