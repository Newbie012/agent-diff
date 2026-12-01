import { createHash } from "node:crypto"
import type { Hunk, Patch, Row } from "../patch/index.ts"

type Changed = "added" | "removed"

type Open = { readonly side: Changed; readonly above: string; readonly lines: Array<string> }

type Walk = { above: { added: string; removed: string }; open: Open | undefined; found: Array<string> }

const plain = (text: string): string => text.trim().replace(/\s+/g, " ")

const fingerprint = (block: Open): string =>
  createHash("sha1")
    .update([block.side, block.above, ...block.lines].join("\n"))
    .digest("hex")
    .slice(0, 20)

const close = (walk: Walk): void => {
  if (walk.open !== undefined) walk.found.push(fingerprint(walk.open))
  walk.open = undefined
}

const changedSide = (row: Row): Changed | undefined => (row.kind === "context" ? undefined : row.kind)

const step = (walk: Walk, row: Row): void => {
  const text = plain(row.text)
  const side = changedSide(row)
  if (side === undefined || text === "" || walk.open?.side !== side) close(walk)
  if (text === "") return
  if (side === undefined) {
    walk.above = { added: text, removed: text }
    return
  }
  walk.open ??= { side, above: walk.above[side], lines: [] }
  walk.open.lines.push(text)
  walk.above = { ...walk.above, [side]: text }
}

const blocksIn = (hunk: Hunk): ReadonlyArray<string> => {
  const walk: Walk = { above: { added: "", removed: "" }, open: undefined, found: [] }
  for (const row of hunk.rows) step(walk, row)
  close(walk)
  return walk.found
}

export const blocksOf = (patch: Patch): ReadonlyArray<string> => patch.hunks.flatMap(blocksIn)
