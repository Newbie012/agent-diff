import type { TestDriver } from "../index.ts"

export type Listed = {
  readonly id: string
  readonly body: string
  readonly doing?: { readonly body: string }
  readonly answers: ReadonlyArray<{ readonly body: string }>
}

export type Refusal = {
  readonly type: string
  readonly suggestion: string
  readonly didYouMean?: string
  readonly known?: ReadonlyArray<string>
  readonly verbs?: ReadonlyArray<string>
  readonly matches?: ReadonlyArray<string>
  readonly reason?: string
}

export const listedOf = (envelope: unknown): ReadonlyArray<Listed> =>
  (envelope as { comments: ReadonlyArray<Listed> }).comments

export const refusalOf = (envelope: unknown): Refusal => (envelope as { error: Refusal }).error

export const comment = { file: "src/api.ts", start: 1, end: 1, body: "why is this here" }

export const commented = async (driver: TestDriver) => {
  const branch = await driver.branch.create({ name: "add-a-third-line" })
  await driver.app.runComment({ branch: branch.name, ...comment })
  const id = listedOf((await driver.app.runTake(branch.worktree)).envelope)[0]?.id ?? ""
  return { branch, id }
}

export const sendNamed = (driver: TestDriver, branch: string, id: string) =>
  driver.app.run([
    "comment",
    "send",
    "--repo",
    driver.app.repoPath(),
    "--branch",
    branch,
    "--file",
    "src/api.ts",
    "--start",
    "1",
    "--end",
    "1",
    "--body",
    `the comment named ${id}`,
    "--id",
    id,
  ])
