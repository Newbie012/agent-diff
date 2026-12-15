import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

describe("when an agent adjusts the page's theme", () => {
  test("then the agent can set the code weight and leave the line height in place on reset", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = driver.app.serve()
    await page.ask(["theme", "set", "--name", "code-leading", "--value", "1.75"])

    // ACT
    const bold = await page.ask(["theme", "set", "--name", "code-weight", "--value", "700"])
    const refused = await page.ask(["theme", "set", "--name", "code-weight", "--value", "1000"])
    const restored = await page.ask(["theme", "reset", "--name", "code-weight"])

    // ASSERT
    expect(bold.answer).toMatchObject({ theme: { values: { "code-weight": 700, "code-leading": 1.75 } } })
    expect(refused).toMatchObject({ exit: 2, answer: { error: { type: "InvalidTheme", name: "code-weight" } } })
    expect(restored.answer).toMatchObject({ theme: { defaults: { "code-weight": 400 }, values: { "code-leading": 1.75 } } })
    expect(restored.answer).not.toHaveProperty("theme.values.code-weight")
  })

  test("then the agent can browse themes and change syntax without losing another theme's colours", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.open()
    const page = driver.app.serve()
    const values = { preset: "github-dark", syntax: "night-owl", "night-owl-tk-function-italic": "off", "warm-accent": "#fed123" }

    // ACT
    const listed = await client.call("theme_list")
    const applied = await client.call("theme_apply", { file: values })
    const restored = await page.ask(["theme", "reset", "--name", "night-owl-tk-function-italic"])
    const follow = await client.call("theme_reset", { name: "syntax" })

    // ASSERT
    expect(listed.structured["themes"]).toEqual(expect.arrayContaining([
      { id: "warm", name: "Warm", type: "dark", source: "adiff" },
      { id: "night-owl", name: "Night Owl", type: "dark", source: "Shiki" },
      { id: "rose-pine-dawn", name: "Rosé Pine Dawn", type: "light", source: "Shiki" },
    ]))
    expect(listed.structured["themes"]).toHaveLength(68)
    expect(applied.structured).toMatchObject({ ok: true, theme: { values } })
    expect(restored.answer).toMatchObject({ theme: { defaults: {
      "github-dark-background": "#24292e", "night-owl-tk-function": "#82aaff", "night-owl-tk-function-italic": "on",
    } } })
    expect(restored.answer).not.toHaveProperty("theme.values.night-owl-tk-function-italic")
    expect(follow.structured).toMatchObject({ theme: { values: { preset: "github-dark", "warm-accent": "#fed123" } } })
    expect(follow.structured).not.toHaveProperty("theme.values.syntax")
  })

  test("then an unknown syntax theme leaves the selected palette unchanged", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = driver.app.serve()
    const saved = await page.ask(["theme", "set", "--name", "preset", "--value", "catppuccin-mocha"])

    // ACT
    const refused = await page.ask(["theme", "set", "--name", "syntax", "--value", "unknown-theme"])
    const read = await page.ask(["theme", "show"])

    // ASSERT
    expect(saved.answer).toMatchObject({ theme: { values: { preset: "catppuccin-mocha" } } })
    expect(refused).toMatchObject({ exit: 2, answer: { error: { type: "InvalidTheme", name: "syntax" } } })
    expect(read.answer).toEqual(saved.answer)
  })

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
