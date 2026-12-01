import type { LayersInput, TestDriver } from "../index.ts"

export const before = Array.from({ length: 20 }, (_, at) => `const keep${at + 1} = ${at + 1}`)

export const after = [
  ...before.slice(0, 2),
  "const three = 'changed'",
  ...before.slice(3, 10),
  "const added1 = 1",
  "const added2 = 2",
  ...before.slice(10, 17),
  ...before.slice(19),
]

export const TALL = "src/tall.ts"

export const oneFile = { files: [{ path: TALL, before, after }] }

export const rewrite = { title: "Rewrite the third line", spans: [{ path: TALL, start: 3, end: 3 }] }

export const growAndTrim = {
  title: "Add two lines and drop two",
  spans: [
    { path: TALL, start: 11, end: 12 },
    { path: TALL, start: 18, end: 19, side: "old" as const },
  ],
}

export const twoLayers: LayersInput = { summary: "One file, two layers", layers: [rewrite, growAndTrim] }

export type Comment = {
  readonly id: string
  readonly body: string
  readonly stand: string
  readonly section: string
  readonly about: string
  readonly movedPast: boolean
  readonly settleable: boolean
  readonly layers: ReadonlyArray<number>
  readonly side: string
  readonly start: number
  readonly end: number
}

export type Part = {
  readonly path: string
  readonly added: number
  readonly removed: number
  readonly read: boolean
  readonly open: number
  readonly stand: string
}

export type Layer = {
  readonly title: string
  readonly done: boolean
  readonly open: number
  readonly stand: string
  readonly parts: ReadonlyArray<Part>
}

export type Row = { readonly kind: string; readonly new?: number; readonly old?: number; readonly layers?: ReadonlyArray<number> }

export type Shown = {
  readonly order: ReadonlyArray<string>
  readonly files: ReadonlyArray<{ readonly path: string; readonly hunks: ReadonlyArray<{ readonly rows: ReadonlyArray<Row> }> }>
}

export const commentsOf = async (driver: TestDriver, worktree: string): Promise<ReadonlyArray<Comment>> =>
  ((await driver.app.run(["comment", "list", "--worktree", worktree])).envelope as { comments: ReadonlyArray<Comment> })
    .comments

export const commentOn = async (driver: TestDriver, worktree: string, line: number, body: string): Promise<Comment> => {
  await driver.app.run(["comment", "send", "--worktree", worktree, "--file", TALL, "--start", String(line), "--end", String(line), "--body", body])
  const found = (await commentsOf(driver, worktree)).find((comment) => comment.body === body)
  if (found === undefined) throw new Error(`no comment says ${body}`)
  return found
}

export const layersOf = async (driver: TestDriver, worktree: string): Promise<ReadonlyArray<Layer>> =>
  ((await driver.app.runLayersShow(worktree)).envelope as { layers: { layers: ReadonlyArray<Layer> } }).layers.layers

export const SPLIT_BEFORE = Array.from({ length: 30 }, (_, at) => `const kept${at + 1} = ${at + 1}`)

export const SPLIT_AFTER = [
  ...SPLIT_BEFORE.slice(0, 5),
  "const ours = 'ours'",
  "const yours = 'yours'",
  "const ours2 = 'ours'",
  ...Array.from({ length: 8 }, (_, at) => `const theirs${at + 1} = 'theirs'`),
  ...SPLIT_BEFORE.slice(5),
]

export const SPLIT = "src/split.ts"

export const splitLayers: LayersInput = {
  summary: "Two layers inside one hunk",
  layers: [
    { title: "Ours", spans: [{ path: SPLIT, start: 6, end: 6 }, { path: SPLIT, start: 8, end: 8 }] },
    { title: "Theirs", spans: [{ path: SPLIT, start: 7, end: 7 }, { path: SPLIT, start: 9, end: 16 }] },
  ],
}

export type QuietRow = Row & { readonly quietIn?: ReadonlyArray<number> }
