import { fileKey, getName, layerKey, READ_LAYERS, ticketKey } from './review-tree.ts'
import type { TreeRow } from './review-tree.ts'
import type { LayerRange } from './stack-types.ts'

interface LayerGroup {
  kind: 'layer'
  key: string
  index: number
  /** The layer's number as adiff gives it: `3`, or `2.2` for a sublayer. */
  address: string
  /** The ticket a sublayer sits under, by its number; null for a plain layer. */
  ticket: number | null
  title: string
  files: string[]
  all: string[]
}

/** A ticket in the rail: its own row, then its sublayers, each a layer of its own. */
interface TicketGroup {
  kind: 'ticket'
  key: string
  number: number
  title: string
  groups: LayerGroup[]
}

/** One numbered entry of the reading order: a plain layer, or a ticket with its sublayers. */
type RailEntry = LayerGroup | TicketGroup

/**
 * The layers' files in the diff; `isShown` leaves out a layer's files the reader hid, by layer. A
 * stacked layer reads its own diff, so it lists every file adiff names, in the branch's diff or not.
 */
const getLayerGroups = (
  layers: readonly {
    title: string
    address: string
    ticket: number | null
    files: string[]
    range: LayerRange | null
  }[],
  {
    present,
    isShown,
  }: { present: readonly string[]; isShown: (index: number, path: string) => boolean },
): LayerGroup[] => {
  const here = new Set(present)

  return layers.map((layer, index) => {
    const all = layer.range === null ? layer.files.filter((path) => here.has(path)) : layer.files

    return {
      kind: 'layer',
      key: layerKey(index),
      index,
      address: layer.address,
      ticket: layer.ticket,
      title: layer.title,
      all,
      files: all.filter((path) => isShown(index, path)),
    }
  })
}

/**
 * The reading order's numbered entries: a ticket stands where its first sublayer does, and holds
 * every sublayer adiff numbers under it. A ticket adiff does not list leaves its sublayers as plain
 * layers, so the rail never walks into a row it cannot draw.
 */
const getRailEntries = (
  groups: readonly LayerGroup[],
  tickets: readonly { number: number; title: string }[],
): RailEntry[] => {
  const entries: RailEntry[] = []

  groups.forEach((group) => {
    const { ticket } = group
    const held = entries.find((entry) => entry.kind === 'ticket' && entry.number === ticket)
    const named = tickets.find((one) => one.number === ticket)

    if (ticket === null || named === undefined) {
      entries.push(group)
    } else if (held?.kind === 'ticket') {
      held.groups.push(group)
    } else {
      entries.push({
        kind: 'ticket',
        key: ticketKey(ticket),
        number: ticket,
        title: named.title,
        groups: [group],
      })
    }
  })

  return entries
}

/** The layers an entry holds: a plain layer itself, a ticket its sublayers. */
const getEntryGroups = (entry: RailEntry): readonly LayerGroup[] =>
  entry.kind === 'ticket' ? entry.groups : [entry]

const getGroupRows = (
  group: LayerGroup,
  { depth, isOpen }: { depth: number; isOpen: (entry: RailEntry) => boolean },
): TreeRow[] => [
  { kind: 'dir', key: group.key, label: group.title, full: group.key, depth },
  ...(isOpen(group)
    ? group.files.map((path): TreeRow => ({
        kind: 'file',
        key: fileKey(group.index, path),
        path,
        label: getName(path),
        depth: depth + 1,
      }))
    : []),
]

const getLayerRows = (entries: readonly RailEntry[], isOpen: (entry: RailEntry) => boolean) =>
  entries.flatMap((entry): TreeRow[] =>
    entry.kind === 'layer'
      ? getGroupRows(entry, { depth: 0, isOpen })
      : [
          { kind: 'dir', key: entry.key, label: entry.title, full: entry.key, depth: 0 },
          ...(isOpen(entry)
            ? entry.groups.flatMap((group) => getGroupRows(group, { depth: 1, isOpen }))
            : []),
        ],
  )

const getLayerOrder = (entries: readonly RailEntry[]) =>
  entries.flatMap((entry) =>
    getEntryGroups(entry).flatMap((group) => group.files.map((path) => fileKey(group.index, path))),
  )

/**
 * The layers rail with the read entries folded into one row at the top, so it starts at the work
 * left. Unfolded, the read entries follow that row; the rest keep the agent's order either way. A
 * ticket folds away only once every sublayer is read: a read sublayer keeps its place.
 */
const foldReadLayers = (
  entries: readonly RailEntry[],
  {
    isDone,
    isOpen,
    isReadOpen,
  }: {
    isDone: (entry: RailEntry) => boolean
    isOpen: (entry: RailEntry) => boolean
    isReadOpen: boolean
  },
) => {
  const done = entries.filter((entry) => isDone(entry))
  const rest = entries.filter((entry) => !isDone(entry))

  if (done.length === 0) {
    return { rows: getLayerRows(entries, isOpen), order: getLayerOrder(entries), done, rest }
  }

  const head: TreeRow = {
    kind: 'dir',
    key: READ_LAYERS,
    label: `${String(done.length)} ${done.length === 1 ? 'layer' : 'layers'} read`,
    full: READ_LAYERS,
    depth: 0,
  }

  const shown = isReadOpen ? [...done, ...rest] : rest

  return { rows: [head, ...getLayerRows(shown, isOpen)], order: getLayerOrder(shown), done, rest }
}

export { foldReadLayers, getEntryGroups, getLayerGroups, getRailEntries }

export type { LayerGroup, RailEntry, TicketGroup }
