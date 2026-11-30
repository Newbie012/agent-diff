import { Option } from "effect"
import type { Hunk, Patch, Row } from "../patch/index.ts"
import type { Side, Span } from "./model.ts"

export type Placed = {
  readonly kind: "added" | "removed"
  readonly new: number | undefined
  readonly old: number | undefined
}

export type Lined = {
  readonly kind: string
  readonly new?: number | undefined
  readonly old?: number | undefined
}

export const sideOf = (span: Pick<Span, "side">): Side => span.side ?? "new"

const nearestBelow = (rows: ReadonlyArray<Lined>): ReadonlyArray<number | undefined> => {
  const found: Array<number | undefined> = Array.from({ length: rows.length })
  let seen: number | undefined
  for (let at = rows.length - 1; at >= 0; at--) {
    found[at] = seen
    seen = rows[at]?.new ?? seen
  }
  return found
}

const nearestAbove = (rows: ReadonlyArray<Lined>): ReadonlyArray<number | undefined> => {
  const found: Array<number | undefined> = Array.from({ length: rows.length })
  let seen: number | undefined
  for (const [at, row] of rows.entries()) {
    found[at] = seen
    seen = row.new ?? seen
  }
  return found
}

export const placedRows = (rows: ReadonlyArray<Lined>): ReadonlyArray<Placed | undefined> => {
  const below = nearestBelow(rows)
  const above = nearestAbove(rows)
  return rows.map((row, at): Placed | undefined => {
    switch (row.kind) {
      case "added":
        return { kind: "added", new: row.new, old: undefined }
      case "removed":
        return { kind: "removed", new: below[at] ?? above[at], old: row.old }
      default:
        return undefined
    }
  })
}

const linedOf = (row: Row): Lined => ({
  kind: row.kind,
  new: Option.getOrUndefined(row.newLine),
  old: Option.getOrUndefined(row.oldLine),
})

export const placedHunk = (hunk: Hunk): ReadonlyArray<Placed> =>
  placedRows(hunk.rows.map(linedOf)).filter((placed) => placed !== undefined)

export const placedPatch = (patch: Patch): ReadonlyMap<Row, Placed> =>
  new Map(
    patch.hunks.flatMap((hunk) => {
      const placed = placedRows(hunk.rows.map(linedOf))
      return hunk.rows.flatMap((row, at) => {
        const one = placed[at]
        return one === undefined ? [] : [[row, one] as const]
      })
    }),
  )

export const heldAt = (placed: Placed, reaches: (side: Side, line: number) => boolean): boolean => {
  const onNew = placed.new ?? placed.old
  if (onNew !== undefined && reaches("new", onNew)) return true
  return placed.kind === "removed" && placed.old !== undefined && reaches("old", placed.old)
}

export const holdsRow = (spans: ReadonlyArray<Span>, path: string, placed: Placed): boolean =>
  heldAt(placed, (side, line) =>
    spans.some((span) => span.path === path && sideOf(span) === side && span.start <= line && span.end >= line),
  )
