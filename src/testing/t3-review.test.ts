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
    'if [ "$2" = show ]; then cat "$STATE"; exit 0; fi',
    'if [ "$2" != send ]; then exit 1; fi',
    'printf "%s\\n" "$3" "$4" >> "$MESSAGES"',
  ]
  await writeFile(cli, script.join("\n"), { mode: 0o755 })
  const thread = { threadId: "review-here", branch: branch.name, worktreePath: branch.worktree, pendingRequestCount: 0 }
  const state = join(driver.repoPath, "thread")
  await writeFile(state, JSON.stringify({ thread }))
  const env = {
    T3CODE_CLI_PATH: cli,
    T3CODE_THREAD_ID: thread.threadId,
    MESSAGES: log,
    STATE: state,
    ADIFF_WEB_URL: "http://localhost:4317",
  }
  const comment = () => driver.app.runComment({
    branch: branch.name, file: "src/api.ts", start: 4, end: 4, body: "Check the empty response",
  })
  return { branch, worktree: branch.worktree, log, env, thread, comment }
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
      scripts: [build, { name: "adiff", command: "adiff t3 review --listen", stopOnSettle: true },
        { name: "Retry adiff", command: "adiff t3 send" }],
    })
  })

  test("then adiff leaves a conflicting T3 Code action and a linked file alone", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const file = join(driver.repoPath, "t3.json")
    const original = '{"scripts":[{"name":"adiff","command":"mine"}]}'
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
    const refused = await Promise.all(changes.map(async (change, index) => {
      const STATE = join(driver.repoPath, `thread-${index}`)
      await writeFile(STATE, JSON.stringify({ thread: { ...thread, ...change } }))
      return driver.app.run(send, { ...env, STATE }, worktree)
    }))

    // ASSERT
    expect(empty.envelope).toMatchObject({ ok: true, t3: { sent: false, unanswered: 0 } })
    for (const result of refused) expect(result.envelope).toMatchObject({ error: { type: "T3Unavailable" } })
    await expect(readFile(log)).rejects.toMatchObject({ code: "ENOENT" })
  })
})

const requests = (log: string) =>
  readFile(log, "utf8").then((text) => text.match(/adiff comment take/g)?.length ?? 0, () => 0)

const received = (log: string, count: number) =>
  expect.poll(() => requests(log), { timeout: 8000 }).toBe(count)

describe("when a reviewer opens a review in T3 Code", () => {
  test("then reinstalling adiff upgrades the T3 Code review action without adding a duplicate", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const file = join(driver.repoPath, "t3.json")
    const old = { name: "Review with adiff", command: "adiff t3 review", stopOnSettle: true }
    const retry = { name: "Send review to agent", command: "adiff t3 send" }
    await writeFile(file, JSON.stringify({ scripts: [old, retry] }))

    // ACT
    await driver.app.run(install, {}, driver.repoPath)

    // ASSERT
    expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({
      scripts: [{ ...old, name: "adiff", command: "adiff t3 review --listen" }, { ...retry, name: "Retry adiff" }],
    })
  })

  test("then each new comment wakes the T3 Code thread once and stays available for the agent to collect", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree, env, comment, log } = await conversation(driver)
    const review = driver.app.t3Review(worktree, env)
    expect(await review.printed()).toContain(encodeURIComponent(worktree))
    expect(await requests(log)).toBe(0)

    // ACT
    await comment()
    await received(log, 1)
    const listed = await driver.app.run(["comment", "list"], {}, worktree)
    const taken = await driver.app.runTake(worktree)
    await comment()
    await received(log, 2)
    await review.close()

    // ASSERT
    expect(listed.envelope).toMatchObject({ comments: [{ taken: false }] })
    expect(taken.envelope).toMatchObject({ comments: [{ body: "Check the empty response" }] })
    expect(await requests(log)).toBe(2)
    expect(await readFile(log, "utf8")).not.toContain("Check the empty response")
  })

  test("then T3 Code waits for a pending question and the next review takes over listening", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree, env, comment, log, thread } = await conversation(driver)
    const first = driver.app.t3Review(worktree, env)
    await first.printed()
    await writeFile(env.STATE, JSON.stringify({ thread: { ...thread, pendingRequestCount: 1 } }))

    // ACT
    await comment()
    const next = driver.app.t3Review(worktree, env)
    await next.printed()
    const ended = await first.ended()
    const waiting = await requests(log)
    await writeFile(env.STATE, JSON.stringify({ thread }))
    await received(log, 1)

    // ASSERT
    expect(ended.code).toBe(0)
    expect(waiting).toBe(0)
    expect((await driver.app.runTake(worktree, 1)).envelope).toMatchObject({
      comments: [{ body: "Check the empty response" }],
    })
    expect(await requests(log)).toBe(1)
  })

  test("then T3 Code hears about a reopened comment again after the agent collected the original", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree, branch, env, comment, log } = await conversation(driver)
    const first = driver.app.t3Review(worktree, env)
    await first.printed()
    await comment()
    await received(log, 1)
    const next = driver.app.t3Review(worktree, env)
    await next.printed()
    await first.ended()
    const taken = await driver.app.runTake(worktree)
    const { comments } = taken.envelope as { comments: { id: string }[] }
    const point = { branch: branch.name, id: comments[0]?.id ?? "" }
    await driver.app.runResolve(point)
    const before = await requests(log)

    // ACT
    await driver.app.runReopen(point)

    // ASSERT
    expect(before).toBe(1)
    await received(log, 2)
  })

  test("then switching branches stops the T3 Code listener without sending a request", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree, branch, env, log } = await conversation(driver)
    const review = driver.app.t3Review(worktree, env)
    await review.printed()

    // ACT
    await driver.branch.switchTo(branch, "unrelated")

    // ASSERT
    expect((await review.ended()).code).toBe(0)
    expect(await requests(log)).toBe(0)
  })

  test("then two T3 Code threads receive only the comments for their own worktrees", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const first = await conversation(driver)
    const other = await driver.branch.create({ name: "another-branch" })
    const thread = { ...first.thread, threadId: "review-there", worktreePath: other.worktree, branch: other.name }
    const state = join(driver.repoPath, "other-thread")
    const log = join(driver.repoPath, "other-messages")
    await writeFile(state, JSON.stringify({ thread }))
    const env = { ...first.env, STATE: state, T3CODE_THREAD_ID: thread.threadId, MESSAGES: log }
    const left = driver.app.t3Review(first.worktree, first.env)
    const right = driver.app.t3Review(other.worktree, env)
    expect(await left.printed()).toContain(encodeURIComponent(first.worktree))
    expect(await right.printed()).toContain(encodeURIComponent(other.worktree))

    // ACT
    await first.comment()
    await received(first.log, 1)
    const before = await requests(log)
    await driver.app.runComment({ branch: other.name, file: "src/api.ts", start: 4, end: 4, body: "Check the other branch" })
    await received(log, 1)

    // ASSERT
    expect(before).toBe(0)
    expect(await requests(first.log)).toBe(1)
    expect(await readFile(first.log, "utf8")).toContain("review-here\n")
    expect(await readFile(log, "utf8")).toContain("review-there\n")
    expect((await driver.app.runTake(first.worktree)).envelope).toMatchObject({ comments: [{ body: "Check the empty response" }] })
    expect((await driver.app.runTake(other.worktree)).envelope).toMatchObject({ comments: [{ body: "Check the other branch" }] })
  })

  test("then a different T3 Code worktree cannot subscribe to the review", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const { worktree, env, log, thread } = await conversation(driver)
    await writeFile(env.STATE, JSON.stringify({ thread: { ...thread, worktreePath: driver.repoPath } }))

    // ACT
    const ended = await driver.app.t3Review(worktree, env).ended()

    // ASSERT
    expect(ended.stderr).toContain("different worktree")
    expect(await requests(log)).toBe(0)
  })
})
