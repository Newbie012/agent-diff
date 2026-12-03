import type { ProseAnchor } from "../domain/layers/index.ts"
import type { ReportedTicket, StackSince } from "../review/index.ts"
import { CONTEXT_STEPS, isReviewed, layerFiles, layerHolds, readIn } from "./files.ts"
import { treeWidth } from "./layout.ts"
import { standMark } from "./marks.ts"
import { threadsOnFiles } from "./notes.ts"
import { type LayerRow, onLayers, onStack, selectedLayer, type TuiState } from "./state.ts"
import { rangeSaid, stackOwner } from "./stack.ts"
import { firstSublayer, sublayerInset, sublayersOf, ticketOf, ticketShut } from "./tickets.ts"
import { clip, counted, wordWrapped, wrapped } from "./words.ts"

export const proseFor = (state: TuiState, path: string): ReadonlyArray<ProseAnchor> => {
  if (!onLayers(state)) return []
  const layer = selectedLayer(state)
  if (layer === undefined) return []
  return layer.prose.filter((anchor) => anchor.path === path)
}

export const layerHolding = (state: TuiState, fileIndex: number): number => {
  if (onStack(state)) return stackOwner(state, fileIndex)
  const path = state.patches[fileIndex]?.path
  const at = state.layers.findIndex((layer) => layer.files.includes(path ?? ""))
  return at === -1 ? state.layerIndex : at
}

export const layerOpen = (state: TuiState, layerIndex: number): boolean =>
  state.openLayers.includes(layerIndex)

const TITLE_ROWS = 2

const heldLines = (text: string, room: number, most: number): ReadonlyArray<string> => {
  const lines = wordWrapped(text, room)
  const held = lines.slice(0, most)
  const last = held.at(-1) ?? ""
  return lines.length > most ? [...held.slice(0, -1), clip(`${last} …`, room)] : held
}

const titleRows = (
  state: TuiState,
  layerIndex: number,
  room: number,
  marked: boolean,
): ReadonlyArray<LayerRow> =>
  heldLines(state.layers[layerIndex]?.title ?? "", room, TITLE_ROWS).map((text, at) => ({
    index: layerIndex,
    kind: "title" as const,
    text,
    lead: at === 0,
    here: at === 0 && marked,
  }))

const shortDir = (dir: string, room: number): string => {
  const whole = `${dir}/`
  if (whole.length <= room) return whole
  const parts = dir.split("/")
  const last = parts.at(-1) ?? ""
  const shrunk = parts.length < 3 ? "" : `${parts[0] ?? ""}/…/${last}/`
  if (shrunk.length > 0 && shrunk.length <= room) return shrunk
  const tail = `…/${last}/`
  if (tail.length <= room) return tail
  return `${clip(last, Math.max(1, room - 1))}/`
}

const onlyMechanical = (since: StackSince | undefined): string => {
  if (since === undefined || since.changes.other > 0) return ""
  const said = [
    ...(since.changes.imports > 0 ? ["imports"] : []),
    ...(since.changes.renamed.length > 0 ? ["renamed"] : []),
  ]
  return said.length === 0 ? "" : ` ${said.join(", ")}`
}

const newBlocks = (state: TuiState, layerIndex: number, path: string): string => {
  const mechanical = onlyMechanical((state.rangeSince[layerIndex] ?? []).find((one) => one.path === path))
  if (mechanical.length > 0) return mechanical
  const partly = (state.rangePartly[layerIndex] ?? []).find((one) => one.path === path)
  return partly === undefined ? "" : ` ${partly.total - partly.read} new`
}

const fileRow = (state: TuiState, layerIndex: number, at: number, room: number): LayerRow => {
  const path = state.patches[at]?.path ?? ""
  const name = path.split("/").at(-1) ?? path
  const fresh = newBlocks(state, layerIndex, path)
  return {
    index: layerIndex,
    kind: "file",
    text: `${clip(name, Math.max(1, room - fresh.length))}${fresh}`,
    lead: false,
    fileIndex: at,
    reviewed: readIn(state, layerIndex, at),
    here: at === state.patchIndex && layerIndex === state.layerIndex,
  }
}

const shownFiles = (state: TuiState, layerIndex: number): ReadonlyArray<number> =>
  layerFiles(state, layerIndex).filter(
    (at) => !(state.hideReviewed && isReviewed(state, at) && at !== state.patchIndex),
  )

const dirOf = (state: TuiState, at: number): string => {
  const parts = (state.patches[at]?.path ?? "").split("/")
  return parts.slice(0, -1).join("/")
}

const groupOf = (state: TuiState, layerIndex: number, at: number): string | undefined => {
  const path = state.patches[at]?.path ?? ""
  return state.layers[layerIndex]?.groups?.find((one) => one.files.includes(path))?.title
}

const fileRows = (
  state: TuiState,
  layerIndex: number,
  room: { readonly dir: number; readonly file: number },
): ReadonlyArray<LayerRow> => {
  const rows: Array<LayerRow> = []
  let held: string | undefined
  let group: string | undefined
  for (const at of shownFiles(state, layerIndex)) {
    const title = groupOf(state, layerIndex, at)
    if (title !== undefined && title !== group) {
      rows.push({ index: layerIndex, kind: "group", text: clip(title, room.dir), lead: false })
      held = undefined
    }
    group = title
    const dir = dirOf(state, at)
    if (dir !== held && dir.length > 0) {
      rows.push({ index: layerIndex, kind: "dir", text: shortDir(dir, room.dir), lead: false })
    }
    held = dir
    rows.push(fileRow(state, layerIndex, at, room.file))
  }
  return rows
}

export const layerRead = (state: TuiState, layerIndex: number): { done: number; all: number } => {
  const files = layerHolds(state, layerIndex)
  return { done: files.filter((at) => readIn(state, layerIndex, at)).length, all: files.length }
}

export const layerDone = (state: TuiState, layerIndex: number): boolean => {
  const read = layerRead(state, layerIndex)
  return read.all > 0 && read.done === read.all
}

export type LayerRoom = {
  readonly title: number
  readonly dir: number
  readonly file: number
}

const NOTHING_LEFT = "nothing in this diff"

const textRows = (
  index: number,
  text: string,
  room: number,
  kind: "count" | "note",
): ReadonlyArray<LayerRow> =>
  wrapped(text, room).map((line) => ({ index, kind, text: line, lead: false }))

const linesSaid = (layer: { readonly added: number; readonly removed: number } | undefined): string => {
  if (layer === undefined) return ""
  const signs = [
    ...(layer.added > 0 ? [`+${layer.added}`] : []),
    ...(layer.removed > 0 ? [`−${layer.removed}`] : []),
  ]
  return signs.length === 0 ? "" : ` · ${signs.join(" ")}`
}

const countRow = (state: TuiState, index: number, room: number): ReadonlyArray<LayerRow> => {
  const read = layerRead(state, index)
  if (read.all === 0) return []
  const one = read.all === 1 ? "file" : "files"
  const said = `${read.done} of ${read.all} ${one} read${linesSaid(state.layers[index])}`
  return textRows(index, said, room, "count")
}

const emptyRows = (state: TuiState, index: number, room: number): ReadonlyArray<LayerRow> => {
  const layer = state.layers[index]
  if (layer === undefined) return []
  const gone = layer.vanished
  const said = gone.length === 0 ? NOTHING_LEFT : `${NOTHING_LEFT}: ${gone.join(", ")}`
  return [...textRows(index, said, room, "count"), ...textRows(index, layer.note, room, "note")]
}

const layerBody = (
  state: TuiState,
  index: number,
  room: LayerRoom,
  shown: ReadonlySet<number>,
): ReadonlyArray<LayerRow> => {
  if (layerRead(state, index).all === 0) return emptyRows(state, index, room.file)
  if (!layerOpen(state, index) || !shown.has(index)) return countRow(state, index, room.file)
  const rows = fileRows(state, index, room)
  return rows.length > 0 ? rows : countRow(state, index, room.file)
}

const rangeRows = (state: TuiState, index: number, room: number): ReadonlyArray<LayerRow> => {
  const said = rangeSaid(state.layers[index])
  if (said.length === 0) return []
  const moved = state.moved.some((one) => one.address === state.layers[index]?.address)
  return [{ index, kind: "range", text: clip(moved ? `${said} moved` : said, room), lead: false }]
}

const holdsCursor = (state: TuiState, index: number): boolean =>
  index === state.layerIndex && layerFiles(state, index).includes(state.patchIndex)

const layerCard = (
  state: TuiState,
  index: number,
  room: LayerRoom,
  shown: ReadonlySet<number>,
): ReadonlyArray<LayerRow> => {
  const body = layerBody(state, index, room, shown)
  const marked = holdsCursor(state, index) && !body.some((row) => row.here === true)
  return [...titleRows(state, index, room.title, marked), ...rangeRows(state, index, room.file), ...body]
}

const NOTE_ROWS = 2

export const ticketRead = (state: TuiState, ticket: ReportedTicket): { done: number; all: number } => {
  const sublayers = sublayersOf(ticket)
  return { done: sublayers.filter((at) => layerDone(state, at)).length, all: sublayers.length }
}

export const ticketDone = (state: TuiState, ticket: ReportedTicket): boolean => {
  const read = ticketRead(state, ticket)
  return read.all > 0 && read.done === read.all
}

const setIn = (room: LayerRoom, inset: number): LayerRoom => ({
  title: Math.max(4, room.title - inset),
  dir: Math.max(4, room.dir - inset),
  file: Math.max(4, room.file - inset),
})

const sublayerCard = (
  state: TuiState,
  index: number,
  room: LayerRoom,
  shown: ReadonlySet<number>,
): ReadonlyArray<LayerRow> => {
  const inset = sublayerInset(state)
  return layerCard(state, index, setIn(room, inset), shown).map((row) => Object.assign({}, row, { inset }))
}

const openSaid = (state: TuiState, ticket: ReportedTicket): string => {
  if (!ticketShut(state, ticket)) return ""
  const threads = threadsOnFiles(state, sublayersOf(ticket).flatMap((at) => layerFiles(state, at)))
  return threads.open > 0 ? ` · ${threads.open}${standMark(threads.stand)}` : ""
}

const ticketCount = (state: TuiState, ticket: ReportedTicket, room: number): ReadonlyArray<LayerRow> => {
  const read = ticketRead(state, ticket)
  const files = counted(ticket.files.length, "file")
  const said = `${files}${linesSaid(ticket)} · ${read.done}/${read.all} parts${openSaid(state, ticket)}`
  return textRows(firstSublayer(ticket), said, room, "count")
}

const ticketHead = (state: TuiState, ticket: ReportedTicket, room: LayerRoom): ReadonlyArray<LayerRow> => {
  const index = firstSublayer(ticket)
  const marked = ticketShut(state, ticket) && sublayersOf(ticket).some((at) => holdsCursor(state, at))
  const title = heldLines(ticket.title, room.title, TITLE_ROWS).map((text, at) => ({
    index,
    kind: "ticket" as const,
    text,
    lead: at === 0,
    here: at === 0 && marked,
  }))
  return [...title, ...ticketCount(state, ticket, room.dir)]
}

const ticketNote = (ticket: ReportedTicket, room: number): ReadonlyArray<LayerRow> =>
  ticket.note.trim().length === 0
    ? []
    : heldLines(ticket.note, room, NOTE_ROWS).map((text) => ({
        index: firstSublayer(ticket),
        kind: "note" as const,
        text,
        lead: false,
      }))

const ticketCard = (
  state: TuiState,
  ticket: ReportedTicket,
  room: LayerRoom,
  shown: ReadonlySet<number>,
): ReadonlyArray<LayerRow> => {
  const head = ticketHead(state, ticket, room)
  if (ticketShut(state, ticket)) return head
  const sublayers = sublayersOf(ticket).flatMap((at) => sublayerCard(state, at, room, shown))
  return [...head, ...ticketNote(ticket, room.file), ...sublayers]
}

const cardAt = (
  state: TuiState,
  index: number,
  room: LayerRoom,
  shown: ReadonlySet<number>,
): ReadonlyArray<LayerRow> => {
  const ticket = ticketOf(state, index)
  if (ticket === undefined) return layerCard(state, index, room, shown)
  return firstSublayer(ticket) === index ? ticketCard(state, ticket, room, shown) : []
}

export const layerRows = (
  state: TuiState,
  room: LayerRoom,
  shown: ReadonlySet<number>,
): ReadonlyArray<LayerRow> =>
  state.layers.flatMap((_, index) => {
    const card = cardAt(state, index, room, shown)
    if (card.length === 0) return []
    return [...(index > 0 ? [{ index, kind: "gap" as const, text: "", lead: false }] : []), ...card]
  })

const nearFirst = (state: TuiState): ReadonlyArray<number> =>
  state.layers
    .map((_, at) => at)
    .filter((at) => layerOpen(state, at))
    .toSorted((one, two) => Math.abs(one - state.layerIndex) - Math.abs(two - state.layerIndex))

export const layerFitted = (
  state: TuiState,
  room: LayerRoom,
  height: number,
): ReadonlyArray<LayerRow> => {
  const every = new Set(state.layers.map((_, at) => at))
  const whole = layerRows(state, room, every)
  if (whole.length <= height) return whole
  const shown = new Set<number>([state.layerIndex])
  for (const at of nearFirst(state)) {
    shown.add(at)
    if (layerRows(state, room, shown).length > height) shown.delete(at)
  }
  shown.add(state.layerIndex)
  return layerRows(state, room, shown)
}

export type RailWindow = {
  readonly rows: ReadonlyArray<LayerRow>
  readonly more: number
  readonly above: number
}

const restingAt = (
  rows: ReadonlyArray<LayerRow>,
  height: number,
  layerIndex: number,
): number => {
  const first = rows.findIndex((row) => row.index === layerIndex)
  if (first === -1) return rows.findIndex((row) => row.here === true) - Math.floor(height / 2)
  const block = rows.findLastIndex((row) => row.index === layerIndex) - first + 1
  return block >= height ? first : first - Math.floor((height - block) / 2)
}

export const railTop = (
  rows: ReadonlyArray<LayerRow>,
  height: number,
  layerIndex: number,
  scroll: number,
): number => {
  const wanted = scroll >= 0 ? scroll : restingAt(rows, height, layerIndex)
  return Math.max(0, Math.min(Math.max(0, rows.length - height), wanted))
}

const PANE_CHROME = 3

export const RAIL_STEP = 2

export const RAIL_GUTTER = 3

export const RAIL_TITLE_LEAD = RAIL_GUTTER + 1

export const RAIL_DIR_LEAD = RAIL_TITLE_LEAD + RAIL_STEP

export const RAIL_FILE_LEAD = RAIL_DIR_LEAD + RAIL_STEP

export const layerRoomIn = (state: TuiState): LayerRoom => {
  const whole = Math.max(8, treeWidth(state.columns) - PANE_CHROME)
  return {
    title: Math.max(4, whole - RAIL_TITLE_LEAD),
    dir: Math.max(4, whole - RAIL_DIR_LEAD),
    file: Math.max(4, whole - RAIL_FILE_LEAD),
  }
}

export const railRowsFor = (state: TuiState): ReadonlyArray<LayerRow> =>
  layerFitted(state, layerRoomIn(state), Math.max(1, state.railRows))

export const railWindow = (
  rows: ReadonlyArray<LayerRow>,
  height: number,
  layerIndex: number,
  scroll = -1,
): RailWindow => {
  if (rows.length <= height) return { rows, more: 0, above: 0 }
  const start = railTop(rows, height, layerIndex, scroll)
  const shown = rows.slice(start, start + height)
  const here = new Set(shown.map((row) => row.index))
  const seen = (from: ReadonlyArray<LayerRow>): number =>
    new Set(from.filter((row) => !here.has(row.index)).map((row) => row.index)).size
  return {
    rows: shown,
    more: seen(rows.slice(start + height)),
    above: seen(rows.slice(0, start)),
  }
}

export const layerContext = (current: number, delta: number): number => {
  const at = CONTEXT_STEPS.indexOf(current)
  const next = Math.max(0, Math.min(CONTEXT_STEPS.length - 1, (at === -1 ? 0 : at) + delta))
  return CONTEXT_STEPS[next] ?? current
}
