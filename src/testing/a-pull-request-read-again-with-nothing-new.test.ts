import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

const oneFile = {
  name: "resend-expired-invites",
  files: [
    {
      path: "src/api.ts",
      before: ["const keep = 0"],
      after: ["const keep = 0", "const first = 1", "const second = 2"],
    },
  ],
}

const thread = {
  id: "PRRT_one",
  path: "src/api.ts",
  line: 2,
  comments: [{ by: "dana", body: "this re-reads the file on every pass" }],
}

const second = {
  id: "PRRT_two",
  path: "src/api.ts",
  line: 3,
  comments: [{ by: "sam", body: "twelve hours would match the runbook" }],
}

describe("when the page reads a pull request's remarks again and the pull request holds nothing new", () => {
  test("then adiff serve tells the page that nothing changed", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.forge.holds([{ branch: branch.name, threads: [thread] }])
    const served = driver.app.serve()
    const watching = await served.watch(["--worktree", branch.worktree])
    const remarks = ["remark", "list", "--repo", driver.app.repoPath(), "--branch", branch.name]
    await served.ask(remarks)
    await served.settledOn(watching.id)

    // ACT
    const changes = await served.changesWhile(watching.id, () => served.ask(remarks))

    // ASSERT
    expect(changes).toEqual([])
  })
})

describe("when the page reads a pull request's remarks again after a new remark arrived", () => {
  test("then adiff serve tells the page that something other than comments changed", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create(oneFile)
    await driver.forge.holds([{ branch: branch.name, threads: [thread] }])
    const served = driver.app.serve()
    const watching = await served.watch(["--worktree", branch.worktree])
    const remarks = ["remark", "list", "--repo", driver.app.repoPath(), "--branch", branch.name]
    await served.ask(remarks)
    await served.settledOn(watching.id)
    await driver.forge.holds([{ branch: branch.name, threads: [thread, second] }])

    // ACT
    const changes = await served.changesWhile(watching.id, () => served.ask(remarks))

    // ASSERT
    expect(changes.flatMap((change) => change.what ?? [])).toEqual(["other"])
  })
})
