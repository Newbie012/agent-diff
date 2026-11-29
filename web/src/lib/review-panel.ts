import type { ThreadSection } from './mark-types.ts'
import type { ReviewThread } from './view-types.ts'

interface PanelRemark {
  id: string
  file: string
  start: number
  end: number
  by: string
  body: string
  state: string
}

interface PanelDraft {
  id: string
  file: string
  start: number
  end: number
  body: string
}

type PanelEntry =
  | { kind: 'thread'; thread: ReviewThread }
  | { kind: 'remark'; remark: PanelRemark }
  | { kind: 'draft'; draft: PanelDraft }

interface PanelSection {
  key: string
  title: string
  entries: PanelEntry[]
}

const TITLES = {
  remarks: 'Remarks',
  dismissed: 'Dismissed',
  held: 'Waiting to be sent',
  asked: 'Waiting on you',
  filed: 'Not picked up',
  with: 'Picked up, no answer',
  answered: 'Answered, not settled',
  movedOn: 'The branch moved past these',
  settled: 'Settled',
  removed: 'Removed',
} as const

type SectionKey = keyof typeof TITLES

/** The terminal panel's order. */
const ORDER: SectionKey[] = [
  'remarks',
  'held',
  'asked',
  'filed',
  'with',
  'answered',
  'movedOn',
  'settled',
  'removed',
  'dismissed',
]

const getPanelSections = ({
  threads,
  remarks,
  drafts,
  isTheirs,
  pile,
}: {
  threads: ReviewThread[]
  remarks: PanelRemark[]
  drafts: PanelDraft[]
  isTheirs: boolean
  /** In the threads view, the section each thread of the pile stood in when the page turned. */
  pile?: ReadonlyMap<string, ThreadSection> | undefined
}): PanelSection[] => {
  const placed = new Map<SectionKey, PanelEntry[]>(ORDER.map((key) => [key, []]))

  remarks
    .filter((remark) => remark.state !== 'accepted')
    .forEach((remark) => {
      placed
        .get(remark.state === 'dismissed' ? 'dismissed' : 'remarks')
        ?.push({ kind: 'remark', remark })
    })

  drafts.forEach((draft) => {
    placed.get('held')?.push({ kind: 'draft', draft })
  })

  threads.forEach((thread) => {
    placed.get(pile?.get(thread.id) ?? thread.section)?.push({ kind: 'thread', thread })
  })

  return ORDER.flatMap((key) => {
    const entries = placed.get(key) ?? []
    const title = key === 'held' && isTheirs ? 'Held for the author' : TITLES[key]

    return entries.length === 0 ? [] : [{ key, title, entries }]
  })
}

const getEntryItem = (entry: PanelEntry) => {
  if (entry.kind === 'thread') {
    return entry.thread
  }

  return entry.kind === 'remark' ? entry.remark : entry.draft
}

const getEntryWhere = (entry: PanelEntry) => {
  if (entry.kind === 'thread' && entry.thread.isAboutBranch) {
    return { file: '', label: 'Reading order', line: 0 }
  }

  const at = getEntryItem(entry)
  const name = at.file.split('/').at(-1) ?? at.file
  const lines = at.start === at.end ? String(at.end) : `${String(at.start)}-${String(at.end)}`

  return { file: at.file, label: `${name}:${lines}`, line: at.start }
}

const getEntryBody = (entry: PanelEntry) => getEntryItem(entry).body.split('\n')[0] ?? ''

/** A section whose rows give the newest message two lines; the others give one, under where. */
const FULL_SECTIONS: ReadonlySet<string> = new Set(['remarks', 'asked', 'with', 'answered'])

/** A section that folds to one line: what is done, removed or dismissed stays out of the way. */
const FOLDED_SECTIONS: ReadonlySet<string> = new Set(['settled', 'removed', 'dismissed'])

/**
 * What a row reads: a thread's newest message, which is the agent's answer or question once there
 * is one, or what it says it is doing while it works; a remark or a held note says what it says.
 */
const getEntryText = (entry: PanelEntry) => {
  if (entry.kind !== 'thread') {
    return getEntryBody(entry)
  }

  const { thread } = entry
  const newest = thread.doing?.body ?? thread.turns.at(-1)?.body ?? thread.body

  return newest.split('\n')[0] ?? ''
}

/** When the newest message was said. */
const getEntryAt = (entry: PanelEntry) => {
  if (entry.kind !== 'thread') {
    return null
  }

  const { thread } = entry

  return thread.doing?.at ?? thread.turns.at(-1)?.at ?? thread.at
}

/** A row reads in the text colour while it holds something the reviewer has not read or decided. */
const isEntryNew = (entry: PanelEntry) => {
  if (entry.kind === 'thread') {
    return entry.thread.unread > 0 || entry.thread.stand === 'asked'
  }

  return entry.kind === 'remark' && entry.remark.state !== 'dismissed'
}

/** The keys the review panel answers while it has them; the rest reach the review. */
const PANEL_KEYS: ReadonlySet<string> = new Set([
  'j',
  'k',
  'ArrowDown',
  'ArrowUp',
  'Enter',
  'Escape',
  'd',
  'X',
])

/** A thread with no line in the diff is read in the panel itself. */
const isReadInPanel = (entry: PanelEntry) =>
  entry.kind === 'thread' && (entry.thread.isMovedPast || entry.thread.isAboutBranch)

const getEntryKey = (entry: PanelEntry) => getEntryItem(entry).id

export {
  PANEL_KEYS,
  FOLDED_SECTIONS,
  FULL_SECTIONS,
  getEntryAt,
  getEntryBody,
  getEntryKey,
  getEntryText,
  getEntryWhere,
  getPanelSections,
  isEntryNew,
  isReadInPanel,
}

export type { PanelDraft, PanelEntry, PanelRemark, PanelSection }
