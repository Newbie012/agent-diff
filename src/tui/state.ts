import { preferences } from "../domain/preferences/index.ts"
import { isMovedPast } from "../domain/review/index.ts"
import type {
  BranchSummary,
  Match,
  Moved,
  PartlyRead,
  ReportedLayer,
  ReportedRemark,
  ReportedTicket,
  StackEnd,
  StackSince,
} from "../review/index.ts"

export type Focus = "tree" | "diff" | "review"

export type StagedComment = {
  readonly id?: string
  readonly at?: string
  readonly file: string
  readonly side: "old" | "new"
  readonly start: number
  readonly end: number
  readonly body: string
  readonly snippet?: string
  readonly settled?: boolean
  readonly removed?: boolean
  readonly outside?: boolean
  readonly outdated?: boolean
  readonly reworded?: boolean
  readonly stale?: boolean
  readonly asks?: boolean
  readonly answers?: ReadonlyArray<string>
  readonly turns?: ReadonlyArray<{ readonly voice: "reviewer" | "agent"; readonly body: string }>
  readonly layerAt?: string
  readonly layerKey?: string
  readonly layerOutdated?: boolean
  readonly layerFile?: string
  readonly written?: { readonly start: number; readonly end: number }
  readonly writtenAddress?: string
  readonly unread?: number
  readonly takenAt?: string
  readonly remark?: string
  readonly rewritten?: boolean
  readonly draft?: string
}
import { sliceHolding, type Written } from "../domain/layers/index.ts"
import { type Patch } from "../domain/patch/index.ts"
import { shownOf, type Reveal } from "./gaps.ts"
import type { Counted } from "../domain/search/index.ts"

export type LayerRow = {
  readonly index: number
  readonly kind: "title" | "ticket" | "range" | "group" | "dir" | "file" | "gap" | "count" | "note"
  readonly text: string
  readonly lead: boolean
  readonly inset?: number
  readonly fileIndex?: number
  readonly reviewed?: boolean
  readonly here?: boolean
}

export type Spot = { readonly row: number; readonly column: number }

export type Clicked = {
  readonly pane: Focus
  readonly file?: number | undefined
  readonly layer?: number | undefined
  readonly entry?: number | undefined
}

export type Picked = {
  readonly row: number
  readonly from: number
  readonly to: number
}

export type ScreenName =
  | "branches"
  | "review"
  | "compose"
  | "palette"
  | "report"
  | "search"
  | "keys"
  | "settings"
  | "base"
  | "editor"
  | "thread"
  | "settling"
  | "sending"

const HOLDS: Readonly<Record<string, keyof TuiState>> = {
  wrap: "wrap",
  sticky: "sticky",
  panel: "panelOpen",
  hideReviewed: "hideReviewed",
  hideSettled: "hideSettled",
  newestFirst: "newestFirst",
  remarks: "remarksOn",
  hold: "hold",
}

export const chosenNow = (state: TuiState): Readonly<Record<string, boolean>> =>
  Object.fromEntries(
    Object.entries(HOLDS).map(([name, held]) => [name, state[held] === true]),
  )

export const withChosen = (state: TuiState, name: string, value: boolean): TuiState => {
  const held = HOLDS[name]
  return held === undefined ? state : { ...state, [held]: value }
}

export type PreferenceRow = {
  readonly name: string
  readonly title: string
  readonly about: string
  readonly on: boolean
  readonly said: string
  readonly here: boolean
}

export const EDITOR_ROW = "editor"

const editorRow = (state: TuiState): PreferenceRow => ({
  name: EDITOR_ROW,
  title: "Open lines in",
  about: "The editor e opens a line in. Return offers the ones on your machine.",
  on: state.editorNow.length > 0,
  said: state.editorNow.length === 0 ? "none found" : state.editorNow,
  here: state.settingsIndex === preferences.length,
})

export const preferenceRows = (state: TuiState): ReadonlyArray<PreferenceRow> => {
  const held = chosenNow(state)
  const toggles = preferences.map((one, at) => {
    const on = held[one.name] ?? one.byDefault
    return {
      name: one.name,
      title: one.title,
      about: one.about,
      on,
      said: on ? "on" : "off",
      here: at === state.settingsIndex,
    }
  })
  return [...toggles, editorRow(state)]
}

export type ForgeAnswer = "asking" | "answered" | "silent"

export type Asking = {
  readonly path: string
  readonly layer: string | undefined
  readonly threads: ReadonlyArray<string>
  readonly advance: boolean
}

export type TuiState = {
  readonly screen: ScreenName
  readonly branches: ReadonlyArray<BranchSummary>
  readonly branchIndex: number
  readonly patches: ReadonlyArray<Patch>
  readonly branchPatches: ReadonlyArray<Patch>
  readonly stack: ReadonlyArray<ReadonlyArray<Patch>>
  readonly rangeRead: ReadonlyArray<ReadonlyArray<string>>
  readonly rangePartly: ReadonlyArray<ReadonlyArray<PartlyRead>>
  readonly rangeSince: ReadonlyArray<ReadonlyArray<StackSince>>
  readonly moved: ReadonlyArray<Moved>
  readonly stackEnd: StackEnd | undefined
  readonly patchIndex: number
  readonly cursor: number
  readonly stop: number
  readonly opened: ReadonlyArray<string>
  readonly replyTo?: string | undefined
  readonly answerTo?: string | undefined
  readonly anchorRow: number
  readonly selecting: boolean
  readonly draft: string
  readonly draftAt: string
  readonly notice: string
  readonly waiting: string
  readonly query: string
  readonly paletteIndex: number
  readonly returnTo: ScreenName
  readonly closed: ReadonlyArray<string>
  readonly vouched: ReadonlyArray<string>
  readonly partsRead: ReadonlyArray<string>
  readonly openMoved: boolean
  readonly refSaid: Readonly<Record<string, string>>
  readonly sent: ReadonlyArray<StagedComment>
  readonly remarks: ReadonlyArray<ReportedRemark>
  readonly held: ReadonlyArray<StagedComment>
  readonly viewport: number
  readonly context: number
  readonly contextWas: number
  readonly top: number
  readonly source: ReadonlyArray<string>
  readonly full: ReadonlyArray<Patch>
  readonly revealed: ReadonlyArray<Reveal>
  readonly focus: Focus
  readonly navOpen: boolean
  readonly wrap: boolean
  readonly sticky: boolean
  readonly pan: number
  readonly layers: ReadonlyArray<ReportedLayer>
  readonly tickets: ReadonlyArray<ReportedTicket>
  readonly topLevel: number
  readonly shutTickets: ReadonlyArray<number>
  readonly layersStale: boolean
  readonly summary: string
  readonly pulls: Readonly<Record<string, string>>
  readonly theirs: Readonly<Record<string, string>>
  readonly reader: "agent" | "author"
  readonly about: string | undefined
  readonly editing: string | undefined
  readonly sendIndex: number
  readonly forge: ForgeAnswer
  readonly layerIndex: number
  readonly openLayers: ReadonlyArray<number>
  readonly rail: "tree" | "layers"
  readonly term: string
  readonly matches: ReadonlyArray<Match>
  readonly refs: ReadonlyArray<string>
  readonly refIndex: number
  readonly editorNow: string
  readonly counted: Counted
  readonly leftOut: number
  readonly around: ReadonlyArray<string>
  readonly matchIndex: number
  readonly arrived: ReadonlyArray<StagedComment>
  readonly panelOpen: boolean
  readonly panelWas: boolean
  readonly panelIndex: number
  readonly columns: number
  readonly reportFull: boolean
  readonly hideReviewed: boolean
  readonly hideSettled: boolean
  readonly picked: Picked | undefined
  readonly newestFirst: boolean
  readonly remarksOn: boolean
  readonly hold: boolean
  readonly tallest: number
  readonly scroll: number
  readonly railRows: number
  readonly railScroll: number
  readonly settingsIndex: number
  readonly beneath: ScreenName
  readonly asking: Asking | undefined
  readonly askIndex: number
  readonly now: number
  readonly focusWas: Focus
}

const nothingReviewed = {
  theirs: {} as Readonly<Record<string, string>>,
  reader: "agent" as const,
  about: undefined as string | undefined,
  editing: undefined as string | undefined,
  sendIndex: 0,
  held: [] as ReadonlyArray<StagedComment>,
  arrived: [] as ReadonlyArray<StagedComment>,
  panelOpen: true,
  panelWas: true,
  panelIndex: 0,
  columns: 0,
  reportFull: true,
  hideReviewed: false,
  hideSettled: false,
  picked: undefined,
  newestFirst: true,
  remarksOn: false,
  hold: false,
  tallest: 0,
  scroll: -1,
  railRows: 12,
  railScroll: -1,
  settingsIndex: 0,
  beneath: "review" as ScreenName,
  asking: undefined,
  askIndex: 0,
  now: 0,
  focusWas: "diff" as Focus,
}

const nothingFound = {
  matches: [] as ReadonlyArray<Match>,
  refs: [] as ReadonlyArray<string>,
  refIndex: 0,
  editorNow: "",
  matchIndex: 0,
  term: "",
  query: "",
  paletteIndex: 0,
}

const noLayers = {
  layers: [] as ReadonlyArray<ReportedLayer>,
  tickets: [] as ReadonlyArray<ReportedTicket>,
  topLevel: 0,
  shutTickets: [] as ReadonlyArray<number>,
  layersStale: false,
  stack: [] as ReadonlyArray<ReadonlyArray<Patch>>,
  rangeRead: [] as ReadonlyArray<ReadonlyArray<string>>,
  rangePartly: [] as ReadonlyArray<ReadonlyArray<PartlyRead>>,
  rangeSince: [] as ReadonlyArray<ReadonlyArray<StackSince>>,
  moved: [] as ReadonlyArray<Moved>,
  stackEnd: undefined as StackEnd | undefined,
  summary: "",
  layerIndex: 0,
  openLayers: [] as ReadonlyArray<number>,
}

export const initialState = (branches: ReadonlyArray<BranchSummary>): TuiState => ({
  ...nothingReviewed,
  screen: "branches",
  branches,
  branchIndex: 0,
  patches: [],
  branchPatches: [],
  patchIndex: 0,
  cursor: 0,
  stop: 0,
  opened: [],
  anchorRow: 0,
  selecting: false,
  draft: "",
  draftAt: "",
  notice: "",
  waiting: "",
  returnTo: "branches",
  closed: [],
  vouched: [],
  partsRead: [],
  openMoved: false,
  refSaid: {},
  sent: [],
  remarks: [],
  viewport: 20,
  context: 3,
  contextWas: 3,
  top: 0,
  source: [],
  full: [],
  revealed: [],
  focus: "diff",
  navOpen: true,
  wrap: false,
  sticky: true,
  pan: 0,
  ...noLayers,
  pulls: {},
  forge: "asking",
  ...nothingFound,
  counted: { file: 0, branch: 0, worktree: 0 },
  leftOut: 0,
  around: [],
  rail: "tree",
})

export const selectedBranch = (state: TuiState): BranchSummary | undefined =>
  state.branches[state.branchIndex]

export const selectedPatch = (state: TuiState): Patch | undefined => shownOf(state)?.patch

export const pullHere = (state: TuiState): string =>
  state.pulls[selectedBranch(state)?.branch ?? ""] ?? ""

export const authorHere = (state: TuiState): string =>
  state.theirs[selectedBranch(state)?.branch ?? ""] ?? ""

export const theirPull = (state: TuiState): boolean => authorHere(state).length > 0

export const heldWhere = (note: Pick<StagedComment, "file" | "start" | "end">): string =>
  note.start === note.end ? `${note.file}:${note.end}` : `${note.file}:${note.start}-${note.end}`

export const noteEditing = (state: TuiState): StagedComment | undefined =>
  state.editing === undefined ? undefined : state.held.find((one) => one.id === state.editing)

export const hasNoPull = (state: TuiState): boolean =>
  state.forge === "answered" && pullHere(state).length === 0

export const onLayers = (state: TuiState): boolean =>
  state.rail === "layers" && state.layers.length > 0

export const selectedLayer = (state: TuiState): ReportedLayer | undefined => state.layers[state.layerIndex]

export const onStack = (state: TuiState): boolean => onLayers(state) && state.stack.length > 0

export const rangedLayer = (state: TuiState): ReportedLayer | undefined => {
  const layer = selectedLayer(state)
  return onStack(state) && layer?.at !== undefined && layer.from !== undefined ? layer : undefined
}

export const movedPast = (comment: Pick<StagedComment, "outside" | "outdated" | "reworded">): boolean =>
  isMovedPast({
    outside: comment.outside === true,
    outdated: comment.outdated === true,
    reworded: comment.reworded === true,
  })

const asWritten = (entry: StagedComment): StagedComment => ({
  ...entry,
  file: entry.layerFile ?? entry.file,
  start: entry.written?.start ?? entry.start,
  end: entry.written?.end ?? entry.end,
  outside: false,
  outdated: entry.layerOutdated === true,
  reworded: false,
})

export const writtenUnder = (layer: ReportedLayer, entry: Pick<StagedComment, "layerAt" | "layerKey">): boolean =>
  entry.layerKey !== undefined && layer.key !== undefined ? entry.layerKey === layer.key : entry.layerAt === layer.at

type WrittenEntry = Pick<StagedComment, "layerAt" | "layerKey" | "file" | "side" | "layerFile" | "written" | "writtenAddress">

const writtenLines = (entry: WrittenEntry): Written | undefined =>
  entry.written === undefined
    ? undefined
    : { path: entry.layerFile ?? entry.file, side: entry.side, start: entry.written.start, end: entry.written.end }

const keptIn = (state: TuiState, layer: ReportedLayer, entry: WrittenEntry): boolean =>
  writtenUnder(layer, entry) && (layer.sliced !== true || writtenLayer(state, entry) === state.layers.indexOf(layer))

export const sentIn = (state: TuiState, layer: ReportedLayer | undefined): ReadonlyArray<StagedComment> => {
  if (layer?.at === undefined) return state.sent
  return state.sent.flatMap((entry) => (keptIn(state, layer, entry) ? [asWritten(entry)] : []))
}

export const sentOn = (state: TuiState): ReadonlyArray<StagedComment> => sentIn(state, rangedLayer(state))

const heldAtHead = (entry: StagedComment): boolean => entry.layerAt === undefined || entry.id !== undefined

export const heldOn = (state: TuiState): ReadonlyArray<StagedComment> => {
  const layer = rangedLayer(state)
  if (layer?.at === undefined) return state.held.filter(heldAtHead)
  return state.held.flatMap((entry) => (keptIn(state, layer, entry) ? [asWritten(entry)] : []))
}

export const writtenLayer = (state: TuiState, entry: WrittenEntry): number | undefined => {
  if (entry.layerAt === undefined || state.stack.length === 0) return undefined
  const found = state.layers.flatMap((layer, at) => (layer.at !== undefined && writtenUnder(layer, entry) ? [at] : []))
  const claims = found.map((at) => ({ address: state.layers[at]?.address ?? "", spans: state.layers[at]?.spans ?? [] }))
  return found[sliceHolding(claims, writtenLines(entry), entry.writtenAddress)]
}

export const placedInLayer = (state: TuiState, entry: StagedComment): StagedComment =>
  writtenLayer(state, entry) === undefined ? entry : asWritten(entry)
