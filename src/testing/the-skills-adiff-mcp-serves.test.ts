import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "./index.ts"

type ServedSkill = {
  readonly uri: string
  readonly frontmatter: { readonly name: string; readonly description: string }
}

const PACKAGED = fileURLToPath(new URL("../../skills/adiff/SKILL.md", import.meta.url))

const skillsIn = (listed: { readonly result?: Record<string, unknown> }): ReadonlyArray<ServedSkill> =>
  (listed.result?.["skills"] ?? []) as ReadonlyArray<ServedSkill>

const textIn = (read: { readonly result?: Record<string, unknown> }): string =>
  (read.result?.["contents"] as ReadonlyArray<{ readonly text: string }> | undefined)?.[0]?.text ?? ""

const bodyOf = (skill: string): string => skill.slice(skill.indexOf("\n---\n"))

describe("when an MCP client asks adiff mcp for its skills", () => {
  test("then adiff mcp declares the skills extension", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)

    // ACT
    const discovered = await client.discover()

    // ASSERT
    const capabilities = discovered.result?.["capabilities"] as { extensions?: Record<string, unknown> }
    expect(capabilities.extensions).toHaveProperty("io.modelcontextprotocol/skills")
  })

  test("then adiff mcp lists the packaged adiff skill under the name review", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.discover()

    // ACT
    const skills = skillsIn(await client.request("skills/list"))

    // ASSERT
    const review = skills.find((skill) => skill.uri === "skill://review/SKILL.md")
    expect(review?.frontmatter.name).toBe("review")
    expect(skills.every((skill) => skill.uri === `skill://${skill.frontmatter.name}/SKILL.md`)).toBe(true)
  })

  test("then the review skill adiff mcp serves reads as the packaged skill does, under its served name", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree)
    await client.discover()
    const packaged = await readFile(PACKAGED, "utf8")

    // ACT
    const served = textIn(await client.request("resources/read", { uri: "skill://review/SKILL.md" }))

    // ASSERT
    expect(served.startsWith("---\nname: review\n")).toBe(true)
    expect(bodyOf(served)).toBe(bodyOf(packaged))
  })

  test("then a client on the earlier protocol revision is served the same skills", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const branch = await driver.branch.create()
    const client = driver.app.mcp(branch.worktree, { push: true })
    await client.open()

    // ACT
    const skills = skillsIn(await client.request("skills/list"))

    // ASSERT
    expect(skills.map((skill) => skill.frontmatter.name)).toContain("review")
  })
})
