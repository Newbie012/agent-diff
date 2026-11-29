import type { Context, Opened } from '@/lib/review-context'
import type { Runs } from '@/lib/review-layer-runs'
import {
  fileKey,
  getLayerAt,
  getTicketAt,
  layerKey,
  READ_LAYERS,
  ticketKey,
} from '@/lib/review-tree'
import type { RailEntry, TreeRow } from '@/lib/review-tree'
import type { ReviewOutline } from '@/lib/view-types'

import { THREADS_START } from './threads-fields'
import type { ThreadsFields } from './threads-fields'

interface ReviewState extends ThreadsFields {
  selected: string
  cursor: string
  collapsed: ReadonlySet<string>
  isHidingReviewed: boolean
  isLayered: boolean
  /** `s` on a branch with no layers: the rail offers to have them written, above the file tree. */
  wantsLayers: boolean
  layerOpen: Readonly<Record<string, boolean>>
  isPanelOpen: boolean
  dialog: 'base' | 'search' | 'keys' | 'more' | 'layers' | null
  focus: 'tree' | 'diff'
  row: number
  anchor: number | null
  context: Context
  opened: Readonly<Record<string, Opened>>
  /** Runs of other layers' lines opened in place, by file. */
  runs: Readonly<Record<string, Runs>>
  isWrapped: boolean
  /** The file and row whose settled threads are open over the code, as `path#row`. */
  settledAt: string | null
}

/**
 * On a phone the review shows one screen at a time: the review panel when it is open, else the
 * diff once a file is opened in it, else the file list.
 */
type PhoneView = 'files' | 'diff' | 'panel'

const getPhoneView = (state: ReviewState): PhoneView => {
  if (state.isPanelOpen) {
    return 'panel'
  }

  return state.focus === 'diff' ? 'diff' : 'files'
}

/** Back from the screen shown on a phone: the panel and the diff go back to the file list. */
const goPhoneBack = (state: ReviewState): ReviewState =>
  state.isPanelOpen ? { ...state, isPanelOpen: false } : { ...state, focus: 'tree', anchor: null }

/** A file opened on a phone fills the screen, over the list or the panel it was opened from. */
const showOnPhone = (state: ReviewState): ReviewState => ({
  ...state,
  isPanelOpen: false,
  focus: 'diff',
})

const getCursorLayer = (state: ReviewState) => getLayerAt(state.cursor)

/**
 * A layer opens as a folder does: with `l`, a click, or when the cursor is on one of its files.
 * Passing its row with `j`/`k` leaves it closed, so the titles can be skimmed.
 */
const isLayerOpen = (state: ReviewState, key: string) =>
  state.layerOpen[key] ?? (key !== READ_LAYERS && state.cursor.startsWith(`${key}:`))

/**
 * A rail entry opens as a layer does. A ticket also opens while the cursor is in one of its
 * sublayers, on its row or on a file, so the reader always sees where the cursor is.
 */
const isEntryOpen = (state: ReviewState, entry: RailEntry) => {
  if (entry.kind === 'layer') {
    return isLayerOpen(state, entry.key)
  }

  const at = getLayerAt(state.cursor)

  return state.layerOpen[entry.key] ?? entry.groups.some((group) => group.index === at)
}

const setLayerOpen = (state: ReviewState, key: string, isOpen: boolean): ReviewState => ({
  ...state,
  layerOpen: { ...state.layerOpen, [key]: isOpen },
})

const PATH_HEAD = 1
const PATH_TAIL = 2

const shortenPath = (path: string) => {
  const segments = path.split('/')

  return segments.length > PATH_HEAD + PATH_TAIL
    ? [...segments.slice(0, PATH_HEAD), '…', ...segments.slice(-PATH_TAIL)].join('/')
    : path
}

const getAncestors = (path: string) =>
  path
    .split('/')
    .slice(0, -1)
    .map((_, index, parts) => parts.slice(0, index + 1).join('/'))

const getInitialState = (block: Pick<ReviewOutline, 'order'>): ReviewState => {
  const [first = ''] = block.order

  return {
    selected: first,
    cursor: `file:${first}`,
    collapsed: new Set(),
    isHidingReviewed: false,
    isLayered: false,
    wantsLayers: false,
    layerOpen: {},
    isPanelOpen: false,
    dialog: null,
    focus: 'tree',
    row: 0,
    anchor: null,
    context: 3,
    opened: {},
    runs: {},
    isWrapped: false,
    settledAt: null,
    ...THREADS_START,
  }
}

const toggleDir = (collapsed: ReadonlySet<string>, dir: string) =>
  collapsed.has(dir)
    ? new Set([...collapsed].filter((candidate) => candidate !== dir))
    : new Set([...collapsed, dir])

/** A click on a layer or a ticket turns it from how it shows now, open by the cursor or by hand. */
const pickLayer = (state: ReviewState, key: string, entries: readonly RailEntry[]): ReviewState => {
  const entry = entries.find((one) => one.key === key)
  const isOpen = entry === undefined ? isLayerOpen(state, key) : isEntryOpen(state, entry)

  return setLayerOpen({ ...state, cursor: key }, key, !isOpen)
}

const pickRow = (
  state: ReviewState,
  row: TreeRow,
  entries: readonly RailEntry[] = [],
): ReviewState => {
  if (row.kind === 'file') {
    return { ...state, selected: row.path, cursor: row.key, row: 0, anchor: null }
  }

  return state.isLayered
    ? pickLayer(state, row.key, entries)
    : { ...state, collapsed: toggleDir(state.collapsed, row.full), cursor: row.key }
}

const moveCursor = (state: ReviewState, { rows, offset }: { rows: TreeRow[]; offset: number }) => {
  const index = rows.findIndex((row) => row.key === state.cursor)
  const next = rows[Math.min(rows.length - 1, Math.max(0, index + offset))]

  if (next === undefined) {
    return state
  }

  return next.kind === 'file'
    ? { ...state, selected: next.path, cursor: next.key, row: 0, anchor: null }
    : { ...state, cursor: next.key }
}

const getCursorFor = (rows: TreeRow[], path: string) =>
  rows.find((row) => row.kind === 'file' && row.path === path)?.key ?? `file:${path}`

const stepTreeFile = (
  state: ReviewState,
  { order, offset, rows }: { order: readonly string[]; offset: number; rows: TreeRow[] },
) => {
  const next = order[order.indexOf(state.selected) + offset]

  if (next === undefined) {
    return state
  }

  return {
    ...state,
    selected: next,
    cursor: getCursorFor(rows, next),
    row: 0,
    anchor: null,
  }
}

const stepLayerFile = (
  state: ReviewState,
  { order, offset }: { order: readonly string[]; offset: number },
) => {
  const at = order.indexOf(state.cursor)
  const from = at === -1 ? order.findIndex((key) => key.endsWith(`:${state.selected}`)) : at
  const next = order[from + offset]

  if (next === undefined) {
    return state
  }

  const layer = getLayerAt(next) ?? 0

  return {
    ...state,
    cursor: next,
    selected: next.slice(`layer:${String(layer)}:`.length),
    row: 0,
    anchor: null,
  }
}

const stepFile = (
  state: ReviewState,
  input: { order: readonly string[]; offset: number; rows: TreeRow[] },
) => (state.isLayered ? stepLayerFile(state, input) : stepTreeFile(state, input))

interface LayerToggle {
  rowsFor: (next: ReviewState) => TreeRow[]
  layerOf: (path: string) => number
}

const toggleLayers = (state: ReviewState, { rowsFor, layerOf }: LayerToggle) => {
  const next = {
    ...state,
    isLayered: !state.isLayered,
    collapsed: new Set<string>(),
    layerOpen: {},
  }

  return next.isLayered
    ? { ...next, cursor: `layer:${String(layerOf(state.selected))}:${state.selected}` }
    : { ...next, cursor: getCursorFor(rowsFor(next), state.selected) }
}

/** `s`: layers or the file tree; with no layers yet, the notice offering to have them written. */
const switchRail = (state: ReviewState, input: LayerToggle & { hasLayers: boolean }) =>
  input.hasLayers ? toggleLayers(state, input) : { ...state, wantsLayers: !state.wantsLayers }

const setCursorLayerOpen = (state: ReviewState, isOpen: boolean) => {
  if (state.cursor === READ_LAYERS || getTicketAt(state.cursor) !== null) {
    return setLayerOpen(state, state.cursor, isOpen)
  }

  const layer = getCursorLayer(state)

  if (layer === null) {
    return state
  }

  const key = `layer:${String(layer)}`
  const closed = setLayerOpen(state, key, isOpen)

  return isOpen ? closed : { ...closed, cursor: key }
}

const withoutKey = (open: Readonly<Record<string, boolean>>, key: string) =>
  Object.fromEntries(Object.entries(open).filter(([candidate]) => candidate !== key))

/** The layer the file is open in: the cursor's when it is on the file, else the first that has it. */
const getFileLayer = (state: ReviewState, layers: readonly { files: readonly string[] }[]) => {
  const at = getLayerAt(state.cursor)

  return at !== null && state.cursor === fileKey(at, state.selected)
    ? at
    : Math.max(
        0,
        layers.findIndex((layer) => layer.files.includes(state.selected)),
      )
}

/**
 * The file on screen always shows in the sidebar, whichever way it was opened (a click, `]`, the
 * panel, search, a type's definition): in the file tree its folders open, in the layers rail its
 * layer opens, and the read layers' row with it when that layer is read. Only a change of file
 * reveals it, so the reader can still close the folder or layer it sits in afterwards.
 */
const revealSelected = (
  previous: ReviewState,
  next: ReviewState,
  layers: readonly { files: readonly string[]; ticket: number | null }[],
): ReviewState => {
  if (next.selected === previous.selected && next.isLayered === previous.isLayered) {
    return next
  }

  if (!next.isLayered) {
    const ancestors = new Set(getAncestors(next.selected))

    return { ...next, collapsed: new Set([...next.collapsed].filter((dir) => !ancestors.has(dir))) }
  }

  const layer = getFileLayer(next, layers)
  const ticket = layers[layer]?.ticket ?? null
  const shut = withoutKey(next.layerOpen, layerKey(layer))

  // A layer with the cursor on one of its files is open unless closed by hand since, and so is
  // the ticket it sits under.
  return {
    ...next,
    cursor: fileKey(layer, next.selected),
    layerOpen: ticket === null ? shut : withoutKey(shut, ticketKey(ticket)),
  }
}

export {
  revealSelected,
  getAncestors,
  getCursorFor,
  getCursorLayer,
  getInitialState,
  getPhoneView,
  goPhoneBack,
  showOnPhone,
  isEntryOpen,
  isLayerOpen,
  setCursorLayerOpen,
  moveCursor,
  pickRow,
  shortenPath,
  stepFile,
  switchRail,
}

export type { PhoneView, ReviewState }
