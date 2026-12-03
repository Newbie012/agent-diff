type SettingId =
  | 'wrap'
  | 'scope'
  | 'readDimmed'
  | 'sinceShown'
  | 'notes'
  | 'others'
  | 'hideRead'
  | 'editor'

type SettingGroup = 'Diff' | 'Layers' | 'Files'

/** One setting of the review as the settings sheet lists it, and as its search finds it. */
interface SettingEntry {
  id: SettingId
  group: SettingGroup
  title: string
  note: string
  /** The key that flips it from anywhere in the review, if it has one. */
  key: string | null
}

const SETTINGS: readonly SettingEntry[] = [
  {
    id: 'wrap',
    group: 'Diff',
    title: 'Wrap long lines',
    note: 'Break long lines instead of scrolling sideways.',
    key: 'w',
  },
  {
    id: 'scope',
    group: 'Diff',
    title: 'Pin the scope',
    note: 'Keep the class and function a line sits in above the diff.',
    key: 'S',
  },
  {
    id: 'readDimmed',
    group: 'Diff',
    title: 'Quiet read blocks',
    note: 'In a stack, lines you already read draw at lower opacity.',
    key: 'Q',
  },
  {
    id: 'sinceShown',
    group: 'Diff',
    title: 'Open on the change since review',
    note: 'A file changed after you read it opens on that change; off, on its full diff.',
    key: 'r',
  },
  {
    id: 'notes',
    group: 'Layers',
    title: 'Layer notes',
    note: "A layer's intro and each file's note over its code.",
    key: 'I',
  },
  {
    id: 'others',
    group: 'Layers',
    title: "Other layers' lines in place",
    note: 'Shown quiet rather than folded.',
    key: 'O',
  },
  {
    id: 'hideRead',
    group: 'Files',
    title: 'Hide read files',
    note: 'A file leaves the list once it is read.',
    key: 'f',
  },
  {
    id: 'editor',
    group: 'Files',
    title: 'Open lines in',
    note: 'The editor a line number, or e, opens.',
    key: null,
  },
]

const GROUP_NOTES: Record<SettingGroup, string> = {
  Diff: '',
  Layers: 'while the rail reads by layers',
  Files: '',
}

/** Whether a piece of text holds what the reader typed in the sheet's search, ignoring case. */
const holdsQuery = (text: string, query: string) =>
  text.toLowerCase().includes(query.trim().toLowerCase())

const isSettingFound = (entry: SettingEntry, query: string) =>
  holdsQuery(entry.title, query) || holdsQuery(entry.note, query) || holdsQuery(entry.group, query)

export { GROUP_NOTES, holdsQuery, isSettingFound, SETTINGS }
export type { SettingEntry, SettingGroup, SettingId }
