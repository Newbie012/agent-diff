import type { Hunk, Patch, Row } from "../patch/index.ts"

export type Renamed = { readonly from: string; readonly to: string }

export type Mechanical = {
  readonly imports: number
  readonly renamed: ReadonlyArray<Renamed>
  readonly other: number
}

type Place = { readonly removed: ReadonlyArray<string>; readonly added: ReadonlyArray<string> }

const IMPORTS =
  /import\s[^;'"]*?["'][^"']+["'];?|import\s*["'][^"']+["'];?|export\s+(?:type\s+)?(?:\*|\{[^}]*\})\s*from\s*["'][^"']+["'];?|from\s+[\w.]+\s+import\s+[\w\s,*()]+/g

const NAME = /([A-Za-z_$][\w$]*)/

const isImports = (lines: ReadonlyArray<string>): boolean =>
  lines.length > 0 && lines.join(" ").replace(IMPORTS, "").trim() === ""

const swapsIn = (before: string, after: string): ReadonlyArray<Renamed> | undefined => {
  const was = before.trim().split(NAME)
  const now = after.trim().split(NAME)
  if (was.length !== now.length) return undefined
  const swaps: Array<Renamed> = []
  for (const [at, piece] of was.entries()) {
    const other = now[at] ?? ""
    if (piece === other) continue
    if (at % 2 === 0) return undefined
    swaps.push({ from: piece, to: other })
  }
  return swaps
}

const renamesIn = (place: Place): ReadonlyArray<Renamed> | undefined => {
  if (place.removed.length === 0 || place.removed.length !== place.added.length) return undefined
  const found: Array<Renamed> = []
  for (const [at, line] of place.removed.entries()) {
    const swaps = swapsIn(line, place.added[at] ?? "")
    if (swaps === undefined) return undefined
    found.push(...swaps)
  }
  return found.length === 0 ? undefined : found
}

const isChange = (row: Row): boolean => row.kind !== "context"

const placesIn = (hunk: Hunk): ReadonlyArray<Place> => {
  const places: Array<{ removed: Array<string>; added: Array<string> }> = []
  let open: { removed: Array<string>; added: Array<string> } | undefined
  for (const row of hunk.rows) {
    if (!isChange(row)) {
      open = undefined
      continue
    }
    if (open === undefined || (row.kind === "removed" && open.added.length > 0)) {
      open = { removed: [], added: [] }
      places.push(open)
    }
    if (row.text.trim() !== "") (row.kind === "added" ? open.added : open.removed).push(row.text)
  }
  return places.filter((place) => place.removed.length + place.added.length > 0)
}

const unique = (renamed: ReadonlyArray<Renamed>): ReadonlyArray<Renamed> => {
  const seen = new Map(renamed.map((one) => [`${one.from}\u0000${one.to}`, one]))
  return [...seen.values()]
}

export const mechanicalIn = (patch: Patch): Mechanical => {
  const places = patch.hunks.flatMap(placesIn)
  const imports = places.filter((place) => isImports([...place.removed, ...place.added]))
  const rest = places.filter((place) => !imports.includes(place))
  const renames = rest.map(renamesIn)
  return {
    imports: imports.length,
    renamed: unique(renames.flatMap((found) => found ?? [])),
    other: renames.filter((found) => found === undefined).length,
  }
}
