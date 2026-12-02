import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

const aFiles = [{ path: "src/a1.ts", before: ["const keep = 0"], after: ["const keep = 0", "const a1 = 1"] }]

const bFiles = [{ path: "src/b1.ts", before: ["const keep = 0"], after: ["const keep = 0", "const b1 = 1"] }]

const stack = async (driver: TestDriver) => {
  const a = await driver.branch.create({ name: "a-first", files: aFiles })
  await driver.branch.commitAll(a, "a")
  return driver.branch.stackOn(a, { name: "b-second", files: bFiles })
}

const threeCommits = [
  { message: "one", files: [{ path: "src/one.ts", lines: ["export const one = 1"] }] },
  { message: "two", files: [{ path: "src/two.ts", lines: ["export const two = 2"] }] },
  { message: "three", files: [{ path: "src/three.ts", lines: ["export const three = 3"] }] },
]

describe("when a reviewer comments on a file only the base they named brings into the diff", () => {
  test("then the comment is sent against the reviewer's base and lands on that file", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const b = await stack(driver)
    const repo = await driver.branch.ownPath()
    const review = ["--repo", repo, "--branch", b.name, "--base", "master"]

    // ACT
    await driver.app.run(["comment", "send", ...review, "--file", "src/a1.ts", "--from", "new:2", "--to", "new:2", "--body", "why a1"])

    // ASSERT
    const listed = await driver.app.run(["comment", "list", ...review])
    expect(listed.envelope).toMatchObject({ comments: [{ file: "src/a1.ts", body: "why a1" }] })
  })
})

describe("when a reviewer holds a draft on a file only the base they named brings into the diff", () => {
  test("then the draft is held against the reviewer's base on that file", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const b = await stack(driver)
    const repo = await driver.branch.ownPath()
    const review = ["--repo", repo, "--branch", b.name]

    // ACT
    await driver.app.run(["draft", "add", ...review, "--base", "master", "--file", "src/a1.ts", "--from", "new:2", "--to", "new:2", "--body", "held a1"])

    // ASSERT
    const listed = await driver.app.run(["draft", "list", ...review, "--fields", "file,body"])
    expect(listed.envelope).toMatchObject({ drafts: [{ file: "src/a1.ts", body: "held a1" }] })
  })
})

describe("when a review names a base relative to HEAD", () => {
  test("then the base is read from the branch's own worktree, not the repository's checkout", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.createStack({ name: "three-commits", commits: threeCommits })
    const repo = await driver.branch.ownPath()

    // ACT
    const progress = await driver.app.run(["review", "progress", "--repo", repo, "--branch", branch.name, "--base", "HEAD~1"])

    // ASSERT
    expect(progress.envelope).toMatchObject({ total: 1 })
  })
})
