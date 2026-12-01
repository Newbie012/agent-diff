import type { LayersInput, TestDriver } from "../index.ts"

export const grown = (path: string, name: string) => ({
  path,
  before: [`const ${name} = 1`],
  after: [`const ${name} = 1`, `const ${name}Added = 2`],
})

export const fiveFiles = {
  files: [
    grown("src/plumbing.ts", "plumbing"),
    grown("src/model.ts", "model"),
    grown("src/mail.ts", "mail"),
    grown("src/accept.ts", "accept"),
    grown("src/roles.ts", "roles"),
  ],
}

export const whole = (path: string) => [{ path, start: 1, end: 2 }]

export const nested: LayersInput = {
  summary: "Invitations in three parts",
  layers: [
    { title: "Shared plumbing", spans: whole("src/plumbing.ts") },
    {
      title: "Team invitations",
      note: "An owner invites a teammate by email.",
      layers: [
        { title: "The model", spans: whole("src/model.ts") },
        { title: "The mail", spans: whole("src/mail.ts") },
        { title: "The accept flow", spans: whole("src/accept.ts") },
      ],
    },
    { title: "Roles", spans: whole("src/roles.ts") },
  ],
}

export const railRows = (frame: string): ReadonlyArray<string> =>
  frame
    .split("\n")
    .slice(1)
    .map((line) => (line.split("│")[1] ?? "").trimEnd())

export const paneOf = (frame: string): string => railRows(frame).join("\n")

export const carrying = (frame: string): string =>
  railRows(frame)
    .filter((row) => row.includes("▎"))
    .join("\n")

export const headerOf = (frame: string): string => frame.split("\n")[0] ?? ""

export const reading = async (driver: TestDriver, layers: LayersInput = nested) => {
  const branch = await driver.branch.create(fiveFiles)
  await driver.app.runLayersSet(branch.worktree, layers)
  return branch
}

export const LONG_BEFORE = Array.from({ length: 30 }, (_, at) => `const kept${at + 1} = ${at + 1}`)

export const LONG_RUN = Array.from({ length: 8 }, (_, at) => `const theirs${at + 1} = 'theirs'`)

export const LONG_AFTER = [...LONG_BEFORE.slice(0, 5), "const ours = 'ours'", ...LONG_RUN, ...LONG_BEFORE.slice(5)]

export const twoPartsOfOneHunk: LayersInput = {
  summary: "One line, then eight another part explains",
  layers: [
    {
      title: "The long file",
      layers: [
        { title: "Our line", spans: [{ path: "src/long.ts", start: 6, end: 6 }] },
        { title: "Their eight lines", spans: [{ path: "src/long.ts", start: 7, end: 14 }] },
      ],
    },
  ],
}

export const withoutRoles: LayersInput = {
  summary: "Invitations, with the roles left out",
  layers: nested.layers.slice(0, 2),
}

export const shrunk = {
  files: [
    grown("src/plumbing.ts", "plumbing"),
    grown("src/model.ts", "model"),
    {
      path: "src/mail.ts",
      before: ["const mail = 1", "const mailQueue = 'old'"],
      after: ["const mail = 1", "const mailAdded = 2"],
    },
    grown("src/accept.ts", "accept"),
    grown("src/roles.ts", "roles"),
  ],
}

export const manyParts = Array.from({ length: 10 }, (_, at) => grown(`src/step${at + 1}.ts`, `step${at + 1}`))

export const tenParts: LayersInput = {
  summary: "One ticket in ten parts",
  layers: [
    { title: "Shared plumbing", spans: whole("src/plumbing.ts") },
    {
      title: "Ten steps",
      layers: manyParts.map((file, at) => ({ title: `Step number ${at + 1}`, spans: whole(file.path) })),
    },
  ],
}
