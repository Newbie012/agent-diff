import { bg, type TextChunk } from "@opentui/core"
import { absurd } from "effect"
import { REMAINDER_TITLE } from "../domain/layers/index.ts"
import { isReviewed } from "./files.ts"
import {
  layerDone,
  type LayerRoom,
  RAIL_DIR_LEAD,
  RAIL_FILE_LEAD,
  RAIL_GUTTER,
  RAIL_TITLE_LEAD,
  ticketDone,
} from "./layerview.ts"
import { marks, standMark } from "./marks.ts"
import { threadsOn } from "./notes.ts"
import { clipMiddle, clipPath } from "./notespane.ts"
import { restingOrHere } from "./panelpane.ts"
import type { LayerRow, TuiState } from "./state.ts"
import { movedBanner, stackEndBanner } from "./stack.ts"
import { palette } from "./theme.ts"
import { addressOf, sublayersOf, ticketOf } from "./tickets.ts"
import type { TreeRow } from "./tree.ts"
import { clip, wrapped } from "./words.ts"
import { PANE_CHROME } from "./chrome.ts"

const INDENT_MAX = 3

const treeLabel = (state: TuiState, row: TreeRow, room: number): string => {
  const indent = " ".repeat(Math.min(row.depth, INDENT_MAX))
  if (row.kind === "file") {
    const lead = `${indent}  `
    return `${lead}${clipMiddle(row.name, Math.max(4, room - lead.length))}`
  }
  const shut = state.closed.includes(row.path)
  const lead = `${indent}${shut ? marks().shut : marks().open} `
  return `${lead}${clipPath(row.name, Math.max(4, room - lead.length))}`
}

export const waitingLabel = (branch: TuiState["branches"][number]): string =>
  branch.unanswered > 0 ? `${branch.unanswered} unanswered` : ""

export const inRange = (state: TuiState, row: number, from: number, to: number): boolean =>
  state.selecting && row >= from && row <= to

const treeMarks = (state: TuiState, row: TreeRow): string => {
  const seen = row.fileIndex !== undefined && isReviewed(state, row.fileIndex) ? marks().done : " "
  const here = row.fileIndex !== undefined && row.fileIndex === state.patchIndex
  return `${here ? marks().cursor : " "}${seen}`
}

const treeTail = (state: TuiState, row: TreeRow): string => {
  if (row.fileIndex === undefined) return "  "
  const threads = threadsOn(state, row.fileIndex)
  return threads.open > 0 ? `${threads.open}${standMark(threads.stand)}`.padStart(3) : "   "
}

export const treeLine = (state: TuiState, row: TreeRow, pane: number): string => {
  const tail = treeTail(state, row)
  const room = Math.max(4, pane - PANE_CHROME - 2 - tail.length)
  return `${treeMarks(state, row)}${clip(treeLabel(state, row, room), room).padEnd(room)}${tail}`
}

const GUTTER = RAIL_GUTTER

const DIR_LEAD = RAIL_DIR_LEAD

const TITLE_LEAD = RAIL_TITLE_LEAD

const FILE_LEAD = RAIL_FILE_LEAD

const STALE_ROOM = 13

const STALE_ASKING = 24

const STALE_LONG = "stale, the branch moved on — press L to ask for a new one"

const STALE_MIDDLE = "stale, the branch moved on"

const STALE_SHORT = "stale"

const staleSaid = (room: number): string => {
  if (room >= STALE_ASKING) return STALE_LONG
  return room >= STALE_ROOM ? STALE_MIDDLE : STALE_SHORT
}

const bannerOf = (said: string, room: number): string =>
  wrapped(said, room)
    .map((line) => ` ${line}`)
    .join("\n")

export const staleBanner = (room: number): string => bannerOf(staleSaid(room), room)

export type RailBanner = { readonly text: string; readonly stale: boolean }

export const railBanner = (state: TuiState, room: number): RailBanner | undefined => {
  if (state.moved.length > 0) return { text: bannerOf(movedBanner(state.moved, room), room), stale: true }
  if (state.layersStale) return { text: staleBanner(room), stale: true }
  if (state.stackEnd !== undefined) return { text: bannerOf(stackEndBanner(state.stackEnd, room), room), stale: false }
  return undefined
}

type LayerLook = {
  readonly lead: number
  readonly mark: string
  readonly paint: string
  readonly prefix?: string
}

export const litRow = (row: LayerRow, state: TuiState, drawn: TextChunk): TextChunk =>
  row.here === true ? bg(restingOrHere(state.focus === "tree"))(drawn) : drawn

const movedHere = (state: TuiState, layerIndex: number): boolean =>
  state.moved.some((one) => one.address === state.layers[layerIndex]?.address)

const leftOver = (state: TuiState, layerIndex: number): boolean =>
  state.layers[layerIndex]?.title === REMAINDER_TITLE

const titlePaint = (state: TuiState, layerIndex: number): string => {
  const here = layerIndex === state.layerIndex
  if (leftOver(state, layerIndex)) return here ? palette.attention : palette.faint
  if (layerDone(state, layerIndex)) return palette.faint
  return here ? palette.ink : palette.muted
}

const titleMark = (state: TuiState, row: LayerRow): string => {
  if (!row.lead) return " "
  if (layerDone(state, row.index)) return marks().done
  if (leftOver(state, row.index)) return "0"
  return addressOf(state, row.index)
}

const titleLook = (state: TuiState, row: LayerRow): LayerLook => ({
  lead: TITLE_LEAD,
  mark: titleMark(state, row),
  paint: titlePaint(state, row.index),
})

const sublayerTitleLook = (state: TuiState, row: LayerRow, inset: number): LayerLook => {
  const mark = row.lead ? titleMark(state, row) : ""
  return {
    lead: TITLE_LEAD,
    mark: " ",
    paint: titlePaint(state, row.index),
    prefix: `${mark.padEnd(inset - 1)} `,
  }
}

const ticketPaint = (state: TuiState, row: LayerRow): string => {
  const ticket = ticketOf(state, row.index)
  if (ticket === undefined) return palette.muted
  if (sublayersOf(ticket).includes(state.layerIndex)) return palette.ink
  return ticketDone(state, ticket) ? palette.faint : palette.muted
}

const ticketMark = (state: TuiState, row: LayerRow): string => {
  const ticket = ticketOf(state, row.index)
  if (!row.lead || ticket === undefined) return " "
  return ticketDone(state, ticket) ? marks().done : ticket.address
}

const ticketLook = (state: TuiState, row: LayerRow): LayerLook => ({
  lead: TITLE_LEAD,
  mark: ticketMark(state, row),
  paint: ticketPaint(state, row),
})

const fileMark = (state: TuiState, row: LayerRow): string => {
  const threads = row.fileIndex === undefined ? undefined : threadsOn(state, row.fileIndex)
  if (threads !== undefined && threads.open > 0) return standMark(threads.stand)
  return row.reviewed === true ? marks().done : " "
}

const fileLook = (state: TuiState, row: LayerRow): LayerLook => ({
  lead: FILE_LEAD,
  mark: fileMark(state, row),
  paint: row.reviewed === true ? palette.added : palette.ink,
})

export const layerLook = (state: TuiState, row: LayerRow): LayerLook => {
  const look = plainLook(state, row)
  const inset = row.inset ?? 0
  if (inset === 0) return look
  return row.kind === "title" ? sublayerTitleLook(state, row, inset) : { ...look, lead: look.lead + inset }
}

const rangeLook = (state: TuiState, row: LayerRow): LayerLook => ({
  lead: DIR_LEAD,
  mark: " ",
  paint: movedHere(state, row.index) ? palette.attention : palette.faint,
})

const fixedLook = (kind: "group" | "dir" | "count" | "gap" | "note"): LayerLook => {
  switch (kind) {
    case "group":
      return { lead: DIR_LEAD, mark: " ", paint: palette.muted }
    case "dir":
    case "count":
      return { lead: DIR_LEAD, mark: " ", paint: palette.faint }
    case "gap":
      return { lead: TITLE_LEAD, mark: " ", paint: palette.faint }
    case "note":
      return { lead: FILE_LEAD, mark: " ", paint: palette.muted }
    default:
      return absurd(kind)
  }
}

const plainLook = (state: TuiState, row: LayerRow): LayerLook => {
  switch (row.kind) {
    case "file":
      return fileLook(state, row)
    case "range":
      return rangeLook(state, row)
    case "title":
      return titleLook(state, row)
    case "ticket":
      return ticketLook(state, row)
    default:
      return fixedLook(row.kind)
  }
}

const layerGutter = (row: LayerRow, look: LayerLook): string => {
  const here = row.here === true ? marks().cursor : " "
  return `${here}${look.mark.padStart(GUTTER - 1)}`
}

export const layerText = (row: LayerRow, look: LayerLook, room: LayerRoom): string =>
  row.kind === "gap"
    ? ""
    : `${layerGutter(row, look)}${" ".repeat(look.lead - GUTTER)}${look.prefix ?? ""}${row.text}`.padEnd(
        room.title + TITLE_LEAD,
      )
