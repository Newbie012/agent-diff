interface DirNode {
  name: string
  full: string
  dirs: DirNode[]
  files: string[]
}

type TreeRow =
  | { kind: 'dir'; key: string; label: string; full: string; depth: number }
  | { kind: 'file'; key: string; path: string; label: string; depth: number }

const SHOWN_SEGMENTS = 2

const getName = (path: string) => path.split('/').at(-1) ?? path

const getParent = (path: string) => path.split('/').slice(0, -1).join('/')

/**
 * The folder tree of the paths, built in one pass over them: a branch can have thousands. The
 * paths come in adiff's tree order, so each folder keeps the order its files arrive in.
 */
const toTree = (paths: readonly string[]): DirNode => {
  const root: DirNode = { name: '', full: '', dirs: [], files: [] }
  const nodes = new Map([['', root]])

  const nodeAt = (full: string): DirNode => {
    const known = nodes.get(full)

    if (known !== undefined) {
      return known
    }

    const node: DirNode = { name: getName(full), full, dirs: [], files: [] }

    nodes.set(full, node)
    nodeAt(getParent(full)).dirs.push(node)

    return node
  }

  paths.forEach((path) => {
    nodeAt(getParent(path)).files.push(path)
  })

  return root
}

const compress = (node: DirNode, name = node.name): DirNode => {
  const [only] = node.dirs

  if (node.files.length === 0 && node.dirs.length === 1 && only !== undefined) {
    return compress(only, name === '' ? only.name : `${name}/${only.name}`)
  }

  return { ...node, name, dirs: node.dirs.map((dir) => compress(dir)) }
}

const shorten = (label: string) => {
  const segments = label.split('/')

  return segments.length > SHOWN_SEGMENTS ? `…/${segments.slice(-SHOWN_SEGMENTS).join('/')}` : label
}

interface Flattening {
  collapsed: ReadonlySet<string>
  rows: TreeRow[]
}

/** Appends the node's rows to `rows`: one list filled in place, as a branch can have thousands. */
const flattenInto = (node: DirNode, depth: number, { collapsed, rows }: Flattening) => {
  node.dirs.forEach((dir) => {
    rows.push({
      kind: 'dir',
      key: `dir:${dir.full}`,
      label: depth === 0 ? shorten(dir.name) : dir.name,
      full: dir.full,
      depth,
    })

    if (!collapsed.has(dir.full)) {
      flattenInto(dir, depth + 1, { collapsed, rows })
    }
  })

  node.files.forEach((path) => {
    rows.push({ kind: 'file', key: `file:${path}`, path, label: getName(path), depth })
  })
}

const flatten = (node: DirNode, collapsed: ReadonlySet<string>) => {
  const rows: TreeRow[] = []

  flattenInto(node, 0, { collapsed, rows })

  return rows
}

const isSameList = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((path, index) => path === right[index])

const NOTHING_COLLAPSED: ReadonlySet<string> = new Set()

const last: { paths: readonly string[]; root: DirNode | null; order: string[] } = {
  paths: [],
  root: null,
  order: [],
}

const buildRoot = (paths: readonly string[]) => {
  const root = toTree(paths)

  return { ...root, dirs: root.dirs.map((dir) => compress(dir)) }
}

const toOrder = (root: DirNode) =>
  flatten(root, NOTHING_COLLAPSED).flatMap((row) => (row.kind === 'file' ? [row.path] : []))

/** A render asks for the tree of the same paths several times, so the last one is kept. */
const getBuilt = (paths: readonly string[]) => {
  if (last.root !== null && isSameList(last.paths, paths)) {
    return { root: last.root, order: last.order }
  }

  const root = buildRoot(paths)

  last.paths = paths
  last.root = root
  last.order = toOrder(root)

  return { root, order: last.order }
}

const getTreeRows = (paths: readonly string[], collapsed: ReadonlySet<string>) =>
  flatten(getBuilt(paths).root, collapsed)

/** The paths as the tree lists them. The list is shared between callers: copy it before changing it. */
const getTreeOrder = (paths: readonly string[]): readonly string[] => getBuilt(paths).order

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

const layerKey = (index: number) => `layer:${String(index)}`

const ticketKey = (number: number) => `ticket:${String(number)}`

const fileKey = (index: number, path: string) => `${layerKey(index)}:${path}`

const LAYER_AT = /^layer:(?<index>\d+)/u

const TICKET_AT = /^ticket:(?<number>\d+)$/u

const getLayerAt = (key: string) => {
  const found = LAYER_AT.exec(key)

  return found?.groups?.['index'] === undefined ? null : Number(found.groups['index'])
}

/** The ticket whose own row the key names, by its number. */
const getTicketAt = (key: string) => {
  const found = TICKET_AT.exec(key)

  return found?.groups?.['number'] === undefined ? null : Number(found.groups['number'])
}

/** The layers' files in the diff; `isShown` leaves out a layer's files the reader hid, by layer. */
const getLayerGroups = (
  layers: readonly { title: string; address: string; ticket: number | null; files: string[] }[],
  {
    present,
    isShown,
  }: { present: readonly string[]; isShown: (index: number, path: string) => boolean },
): LayerGroup[] => {
  const here = new Set(present)

  return layers.map((layer, index) => {
    const all = layer.files.filter((path) => here.has(path))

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
 * every sublayer adiff numbers under it.
 */
const getRailEntries = (
  groups: readonly LayerGroup[],
  tickets: readonly { number: number; title: string }[],
): RailEntry[] =>
  groups.reduce<RailEntry[]>((entries, group) => {
    if (group.ticket === null) {
      return [...entries, group]
    }

    const held = entries.find((entry) => entry.kind === 'ticket' && entry.number === group.ticket)

    if (held?.kind === 'ticket') {
      held.groups.push(group)

      return entries
    }

    const title = tickets.find((ticket) => ticket.number === group.ticket)?.title ?? ''

    return [
      ...entries,
      {
        kind: 'ticket',
        key: ticketKey(group.ticket),
        number: group.ticket,
        title,
        groups: [group],
      },
    ]
  }, [])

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

/** What the order is now, so a request for a new one knows when it has arrived. */
const getOrderKey = (layers: readonly { title: string; files: readonly string[] }[]) =>
  layers.map((layer) => `${layer.title}:${String(layer.files.length)}`).join('|')

/** The one row that stands for every layer already read, folded by default. */
const READ_LAYERS = 'layer:read'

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

const getFolder = (path: string) => getParent(path)

const SHORT_FOLDER_PARTS = 3

const shortenFolder = (folder: string) => {
  const parts = folder.split('/')

  return parts.length < SHORT_FOLDER_PARTS
    ? `${folder}/`
    : `${parts[0] ?? ''}/…/${parts.at(-1) ?? ''}/`
}

export {
  fileKey,
  getOrderKey,
  foldReadLayers,
  READ_LAYERS,
  getEntryGroups,
  getFolder,
  getLayerAt,
  getLayerGroups,
  getLayerOrder,
  getLayerRows,
  getRailEntries,
  getTicketAt,
  getName,
  getTreeOrder,
  getTreeRows,
  layerKey,
  ticketKey,
  shorten,
  shortenFolder,
}

export type { LayerGroup, RailEntry, TicketGroup, TreeRow }
