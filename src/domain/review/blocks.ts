import { createHash } from "node:crypto"
import type { Patch } from "../patch/index.ts"

export type BlockRow = { readonly kind: string; readonly text: string }

export type BlockHunk = { readonly rows: ReadonlyArray<BlockRow> }

export type Block = {
  readonly key: string
  readonly lines: ReadonlyArray<string>
  readonly rows: ReadonlyArray<BlockRow>
}

export type Read = { readonly line: (key: string) => boolean; readonly block: (key: string) => boolean }

type Changed = "added" | "removed"

type Open = {
  readonly side: Changed
  readonly above: string
  readonly texts: Array<string>
  readonly lines: Array<string>
  readonly rows: Array<BlockRow>
}

type Walk = { above: { added: Array<string>; removed: Array<string> }; open: Open | undefined; found: Array<Block> }

const LOOK_UP = 3

const plain = (text: string): string => text.trim().replace(/\s+/g, " ")

const lineKey = (side: Changed, above: string, text: string): string =>
  createHash("sha1").update([side, above, text].join("\n")).digest("hex").slice(0, 20)

const blockKey = (block: Open): string =>
  createHash("sha1")
    .update([block.side, block.above, ...block.texts].join("\n"))
    .digest("hex")
    .slice(0, 20)

const close = (walk: Walk): void => {
  if (walk.open !== undefined) walk.found.push({ key: blockKey(walk.open), lines: walk.open.lines, rows: walk.open.rows })
  walk.open = undefined
}

const changedSide = (row: BlockRow): Changed | undefined => {
  if (row.kind === "added") return "added"
  if (row.kind === "removed") return "removed"
  return undefined
}

const nearest = (lines: ReadonlyArray<string>): string => lines.findLast((line) => line !== "") ?? ""

const seen = (lines: ReadonlyArray<string>, text: string): Array<string> => [...lines, text].slice(-LOOK_UP)

const holdContext = (walk: Walk, text: string): void => {
  close(walk)
  walk.above = { added: seen(walk.above.added, text), removed: seen(walk.above.removed, text) }
}

const holdChanged = (walk: Walk, row: BlockRow, side: Changed, text: string): void => {
  if (text === "" || walk.open?.side !== side) close(walk)
  if (text !== "") {
    walk.open ??= { side, above: nearest(walk.above[side]), texts: [], lines: [], rows: [] }
    walk.open.texts.push(text)
    walk.open.lines.push(lineKey(side, nearest(walk.above[side]), text))
    walk.open.rows.push(row)
  }
  walk.above = { ...walk.above, [side]: seen(walk.above[side], text) }
}

const step = (walk: Walk, row: BlockRow): void => {
  const side = changedSide(row)
  if (side !== undefined) holdChanged(walk, row, side, plain(row.text))
  else if (row.kind === "context") holdContext(walk, plain(row.text))
}

const blocksInHunk = (hunk: BlockHunk): ReadonlyArray<Block> => {
  const walk: Walk = { above: { added: [], removed: [] }, open: undefined, found: [] }
  for (const row of hunk.rows) step(walk, row)
  close(walk)
  return walk.found
}

export const blocksIn = (hunks: ReadonlyArray<BlockHunk>): ReadonlyArray<Block> => hunks.flatMap(blocksInHunk)

export const blocksOf = (patch: Patch): ReadonlyArray<Block> => blocksIn(patch.hunks)

export const linesOf = (patch: Patch): ReadonlyArray<string> => blocksOf(patch).flatMap((block) => block.lines)

export const isBlockRead = (block: Block, read: Read): boolean => read.block(block.key) || block.lines.every(read.line)

export const rowsRead = <R extends BlockRow>(
  hunks: ReadonlyArray<{ readonly rows: ReadonlyArray<R> }>,
  read: Read,
): ReadonlySet<R> => {
  const rows = new Set<BlockRow>(blocksIn(hunks).flatMap((block) => (isBlockRead(block, read) ? block.rows : [])))
  return new Set(hunks.flatMap((hunk) => hunk.rows.filter((row) => rows.has(row))))
}
