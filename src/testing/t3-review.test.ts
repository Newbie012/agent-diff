import { readFile, symlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

const install = ["install", "t3"]
const send = ["t3", "send"]

const conversation = async (driver: TestDriver) => {
  const branch = await driver.branch.create()
  const cli = join(driver.repoPath, "t3 cli")
  const log = join(driver.repoPath, "conversation")
  const script = [
    "#!/bin/sh",
    'if [ "$2" = show ]; then echo "$STATE"; exit 0; fi',
    'if [ "$2" != send ]; then exit 1; fi',
    'printf "%s\\n" "$3" "$4" >> "$MESSAGES"',
  ]
  await writeFile(cli, script.join("\n"), { mode: 0o755 })
  const thread = { threadId: "review-here", branch: branch.name, worktreePath: branch.worktree, pendingRequestCount: 0 }
  const env = { T3CODE_CLI_PATH: cli, T3CODE_THREAD_ID: thread.threadId, MESSAGES: log, STATE: JSON.stringify({ thread }) }
  const comment = () => driver.app.runComment({
    branch: branch.name, file: "src/api.ts", start: 4, end: 4, body: "Check the empty response",
  })
  return { worktree: branch.worktree, log, env, thread, comment }
}

describe("when a reviewer installs adiff in T3 Code", () => {
  test("then adiff refuses unknown answer fields before writing a T3 Code file or messaging the agent", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree, env, comment, log } = await conversation(driver)
    await comment()

    // ACT
    const installed = await driver.app.run([...install, "--fields", "missing"], env, worktree)
    const sent = await driver.app.run([...send, "--fields", "missing"], env, worktree)

    // ASSERT
    expect(installed.envelope).toMatchObject({ error: { type: "UnknownField" } })
    expect(sent.envelope).toMatchObject({ error: { type: "UnknownField" } })
    await expect(readFile(join(worktree, "t3.json"))).rejects.toMatchObject({ code: "ENOENT" })
    await expect(readFile(log)).rejects.toMatchObject({ code: "ENOENT" })
  })

  test("then T3 Code keeps the project's actions and lists each review action once", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const file = join(driver.repoPath, "t3.json")
    const build = { name: "Build", command: "make" }
    await writeFile(file, JSON.stringify({ scripts: [build], defaultThreadEnvMode: "worktree" }))

    // ACT
    const first = await driver.app.run(install, {}, driver.repoPath)
    const second = await driver.app.run(install, {}, driver.repoPath)

    // ASSERT
    expect(first.envelope).toMatchObject({ ok: true, t3: { changed: true } })
    expect(second.envelope).toMatchObject({ ok: true, t3: { changed: false } })
    expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({
      defaultThreadEnvMode: "worktree",
      scripts: [build, { name: "Review with adiff", command: "adiff t3 review", stopOnSettle: true },
        { name: "Send review to agent", command: "adiff t3 send" }],
    })
  })

  test("then adiff leaves a conflicting T3 Code action and a linked file alone", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const file = join(driver.repoPath, "t3.json")
    const original = '{"scripts":[{"name":"Review with adiff","command":"mine"}]}'
    const { worktree } = await driver.branch.create()
    await writeFile(file, original)
    const other = join(worktree, "settings")
    await writeFile(other, "{}")
    await symlink(other, join(worktree, "t3.json"))

    // ACT
    const conflict = await driver.app.run(install, {}, driver.repoPath)
    const linked = await driver.app.run(install, {}, worktree)

    // ASSERT
    expect(conflict.envelope).toMatchObject({ error: { type: "T3Unavailable" } })
    expect(linked.envelope).toMatchObject({ error: { type: "T3Unavailable" } })
    expect(await readFile(file, "utf8")).toBe(original)
    expect(await readFile(other, "utf8")).toBe("{}")
  })

  test("then the T3 Code review help explains how the link prints", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()

    // ACT
    const help = await driver.app.run(["t3", "review", "--help"])

    // ASSERT
    expect(help.stdout).toContain("plain text")
  })

  test("then adiff serve refuses the T3 Code actions and installer", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const server = driver.app.serve()

    // ACT
    const answers = await Promise.all([install, send, ["t3", "review"]].map((args) => server.ask(args)))

    // ASSERT
    for (const reply of answers) expect(reply.answer).toMatchObject({ error: { type: "NotServed" } })
  })

  test("then the T3 Code review link names the thread's worktree on the configured page", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree } = await driver.branch.create({ name: "one&two" })

    // ACT
    const result = await driver.app.run(["t3", "review"], { ADIFF_WEB_URL: "https://review.example/" }, worktree)

    // ASSERT
    expect(result.stdout.trim()).toBe(`https://review.example/review?worktree=${encodeURIComponent(worktree)}`)
  })
})

describe("when a reviewer sends a review from T3 Code", () => {
  test("then the T3 Code thread gets one request and the agent can still collect the new comment", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree, env, comment, log } = await conversation(driver)
    await comment()

    // ACT
    const sent = await driver.app.run(send, env, worktree)

    // ASSERT
    expect(sent.envelope).toMatchObject({ ok: true, t3: { sent: true, unanswered: 1 } })
    const received = await readFile(log, "utf8")
    expect(received).toContain("review-here\n")
    expect(received).toContain("adiff comment take")
    expect(received).toContain("adiff comment answer")
    expect(received).not.toContain("Check the empty response")
    expect((await driver.app.runTake(worktree, 1)).envelope).toMatchObject({
      comments: [{ body: "Check the empty response" }],
    })
  })

  test("then T3 Code receives nothing for an empty review or a thread waiting for input or in another worktree", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree, env, comment, log, thread } = await conversation(driver)

    // ACT
    const empty = await driver.app.run(send, env, worktree)
    await comment()
    const changes = [{ pendingRequestCount: 1 }, { worktreePath: driver.repoPath }, { branch: "other" }]
    const refused = await Promise.all(changes.map((change) => {
      const STATE = JSON.stringify({ thread: { ...thread, ...change } })
      return driver.app.run(send, { ...env, STATE }, worktree)
    }))

    // ASSERT
    expect(empty.envelope).toMatchObject({ ok: true, t3: { sent: false, unanswered: 0 } })
    for (const result of refused) expect(result.envelope).toMatchObject({ error: { type: "T3Unavailable" } })
    await expect(readFile(log)).rejects.toMatchObject({ code: "ENOENT" })
  })
})
