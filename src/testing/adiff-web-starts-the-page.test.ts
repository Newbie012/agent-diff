import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

const exec = promisify(execFile)

type StandInSaid = { readonly adiff: string; readonly runs: string }

const askedOf = async (address: string): Promise<StandInSaid> =>
  (await (await fetch(address)).json()) as StandInSaid

describe("when a person runs adiff web", () => {
  test("then adiff web prints the address of the page, and the page answers at that address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = await driver.app.standInPage()
    const port = await driver.app.freePort()

    // ACT
    const started = driver.app.web({ ADIFF_WEB_DIR: page, PORT: String(port) })
    const address = await started.printed()

    // ASSERT
    expect(address).toBe(`http://localhost:${port}`)
    expect((await fetch(address)).status).toBe(200)
  })

  test("then the page adiff web starts asks the adiff that started it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const manifest = await import("../../package.json", { with: { type: "json" } })
    const page = await driver.app.standInPage()
    const port = await driver.app.freePort()

    // ACT
    const started = driver.app.web({ ADIFF_WEB_DIR: page, PORT: String(port) })
    const said = await askedOf(await started.printed())

    // ASSERT
    const [command = "", ...lead] = said.adiff.split(" ")
    const version = await exec(command, [...lead, "--version"])
    expect(version.stdout.trim()).toBe(manifest.default.version)
  })

  test("then the page adiff web starts keeps its headless runs under the store", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = await driver.app.standInPage()
    const port = await driver.app.freePort()

    // ACT
    const started = driver.app.web({ ADIFF_WEB_DIR: page, PORT: String(port), ADIFF_ROOT: "/tmp/adiff-store" })
    const said = await askedOf(await started.printed())

    // ASSERT
    expect(said.runs).toBe("/tmp/adiff-store/web/runs")
  })

  test("then adiff web --json prints the address and the port in the envelope", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = await driver.app.standInPage()
    const port = await driver.app.freePort()

    // ACT
    const started = driver.app.web({ ADIFF_WEB_DIR: page, PORT: String(port) }, ["--json"])
    const printed = await started.printed()

    // ASSERT
    expect(JSON.parse(printed)).toEqual({
      ok: true,
      page: { url: `http://localhost:${port}`, port },
    })
  })

  test("then adiff web exits 0 when it is interrupted, and the page stops answering", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = await driver.app.standInPage()
    const port = await driver.app.freePort()
    const started = driver.app.web({ ADIFF_WEB_DIR: page, PORT: String(port) })
    const address = await started.printed()

    // ACT
    await started.close()
    const ended = await started.ended()

    // ASSERT
    expect(ended.code).toBe(0)
    await expect(fetch(address)).rejects.toThrow()
  })
})

describe("when adiff upgrade runs while adiff web serves a page", () => {
  test("then the original address serves the upgraded page with the same settings", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const registry = await driver.app.setRegistry({ alpha: "9.9.9" })
    const install = await driver.app.installedBy("brew")
    const page = await driver.app.standInPage({ build: "old" })
    const port = await driver.app.freePort()
    const started = driver.app.web({
      ADIFF_WEB_DIR: page,
      PORT: String(port),
      ADIFF_BIN: "custom-adiff",
      ADIFF_WEB_RUNS: driver.workspacePath,
    })
    const address = await started.printed()
    await driver.app.standInPage({ build: "new" })

    // ACT
    const result = await driver.app.run(["upgrade", "--json"], { ...install, ADIFF_REGISTRY: registry })
    const answer = await askedOf(address)
    await started.close()

    // ASSERT
    expect(result.envelope).toMatchObject({ ok: true, upgrade: { ran: true } })
    expect(answer).toEqual({ build: "new", adiff: "custom-adiff", runs: driver.workspacePath })
    expect(await started.ended()).toMatchObject({ code: 0, stdout: `${address}\n` })
    await expect(fetch(address)).rejects.toThrow()
  })

  test("then a check, a failed install and an upgrade in another store leave the page running", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const registry = await driver.app.setRegistry({ alpha: "9.9.9" })
    const page = await driver.app.standInPage({ build: "old" })
    const port = await driver.app.freePort()
    const started = driver.app.web({ ADIFF_WEB_DIR: page, PORT: String(port) })
    const address = await started.printed()
    await driver.app.standInPage({ build: "new" })
    const failed = await driver.app.installedBy("npm", { fails: true })

    // ACT
    const failure = await driver.app.run(["upgrade"], { ...failed, ADIFF_REGISTRY: registry })
    const install = await driver.app.installedBy("npm")
    const env = { ...install, ADIFF_REGISTRY: registry }
    const check = await driver.app.run(["upgrade", "--check"], env)
    const other = await driver.app.run(["upgrade"], { ...env, ADIFF_ROOT: driver.workspacePath })

    // ASSERT
    expect([failure.code, check.code, other.code]).toEqual([1, 0, 0])
    expect(await askedOf(address)).toMatchObject({ build: "old" })
  })

  test("then the JSON answer separates a successful install from a failed page restart", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const registry = await driver.app.setRegistry({ alpha: "9.9.9" })
    const install = await driver.app.installedBy("bun")
    const page = await driver.app.standInPage()
    const port = await driver.app.freePort()
    const started = driver.app.web({ ADIFF_WEB_DIR: page, PORT: String(port) })
    await started.printed()
    await driver.app.standInPage({ stops: "startup failed" })

    // ACT
    const result = await driver.app.run(["upgrade", "--json"], { ...install, ADIFF_REGISTRY: registry })

    // ASSERT
    expect(result.code).toBe(0)
    expect(result.stderr).toBe("")
    expect(result.envelope).toMatchObject({ ok: true, upgrade: { ran: true, restartFailed: [port] } })
  })

  test("then the upgrade names the port when the installed page cannot start", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const registry = await driver.app.setRegistry({ alpha: "9.9.9" })
    const install = await driver.app.installedBy("npm")
    const page = await driver.app.standInPage()
    const port = await driver.app.freePort()
    const started = driver.app.web({ ADIFF_WEB_DIR: page, PORT: String(port) })
    await started.printed()
    await driver.app.standInPage({ stops: "startup failed" })

    // ACT
    const result = await driver.app.run(["upgrade"], { ...install, ADIFF_REGISTRY: registry })

    // ASSERT
    expect(result.code).toBe(1)
    expect(result.stdout).toContain("adiff 9.9.9 is installed now.")
    expect(result.stderr).toContain(String(port))
    expect(result.stderr).toContain("adiff web")
  })
})

describe("when PORT is not a port", () => {
  test("then adiff web refuses with BadOption and prints no address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = await driver.app.standInPage()

    // ACT
    const ended = await driver.app.web({ ADIFF_WEB_DIR: page, PORT: "the-usual" }).ended()

    // ASSERT
    expect(ended.code).toBe(2)
    expect(ended.stdout).toBe("")
    expect(JSON.parse(ended.stderr)).toMatchObject({
      ok: false,
      error: { type: "BadOption", option: "PORT", given: "the-usual" },
    })
  })
})

describe("when adiff has no page beside it", () => {
  test("then adiff web refuses with PageNotShipped and names the Homebrew install that carries the page", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const ended = await driver.app.web({ ADIFF_WEB_DIR: driver.app.repoPath() }).ended()

    // ASSERT
    expect(ended.code).toBe(1)
    expect(JSON.parse(ended.stderr)).toMatchObject({
      ok: false,
      error: { type: "PageNotShipped", suggestion: expect.stringContaining("brew install Newbie012/tap/adiff") },
    })
  })
})

describe("when the page stops before it answers", () => {
  test("then adiff web refuses with PageStopped and carries the last line the page wrote", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = await driver.app.standInPage({ stops: "listen EADDRINUSE: address already in use" })
    const port = await driver.app.freePort()

    // ACT
    const ended = await driver.app.web({ ADIFF_WEB_DIR: page, PORT: String(port) }).ended()

    // ASSERT
    expect(ended.code).toBe(1)
    expect(ended.stdout).toBe("")
    expect(JSON.parse(ended.stderr)).toMatchObject({
      ok: false,
      error: { type: "PageStopped", port, said: "listen EADDRINUSE: address already in use" },
    })
  })
})

describe("when another program already listens on the port", () => {
  test("then adiff web refuses with PageStopped, names the port in use and prints no address", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const page = await driver.app.standInPage()
    const held = new URL(await driver.app.setRegistry({})).port

    // ACT
    const ended = await driver.app.web({ ADIFF_WEB_DIR: page, PORT: held }).ended()

    // ASSERT
    expect(ended.code).toBe(1)
    expect(ended.stdout).toBe("")
    expect(JSON.parse(ended.stderr)).toMatchObject({
      ok: false,
      error: { type: "PageStopped", port: Number(held), said: `Port ${held} is already in use.` },
    })
  })
})

describe("when a second client asks adiff serve for adiff web", () => {
  test("then serve refuses adiff web with NotServed", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const served = driver.app.serve()

    // ACT
    const answered = await served.ask(["web"])

    // ASSERT
    expect(answered.answer).toMatchObject({ ok: false, error: { type: "NotServed" } })
  })
})
