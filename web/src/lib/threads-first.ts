import { getPanelSections } from './review-panel.ts'
import type { ReviewThread } from './view-types.ts'

/** The sections whose threads need the reviewer, which the threads view works through. */
type PileSection = 'asked' | 'answered' | 'movedOn'

const PILE_SECTIONS: ReadonlySet<string> = new Set<PileSection>(['asked', 'answered', 'movedOn'])

const isPileSection = (key: string): key is PileSection => PILE_SECTIONS.has(key)

/** A thread in the pile, with the section it stood in when the page turned. */
interface PileEntry {
  id: string
  section: PileSection
}

type Pile = readonly PileEntry[]

/**
 * A thread is handled once it no longer waits on the reviewer: settled, removed, or answered back
 * so that it waits on the agent again, which a reply shows at once as the newest message being
 * yours. A thread gone from the review counts as handled too.
 */
const isHandled = (thread: ReviewThread | undefined) =>
  thread === undefined ||
  thread.isSettled ||
  thread.state === 'removed' ||
  thread.turns.at(-1)?.voice === 'reviewer' ||
  (thread.stand !== 'asked' && thread.stand !== 'answered')

/** Every thread that needs the reviewer, in the panel's order: the pile the threads view walks. */
const makePile = (threads: ReviewThread[]): Pile =>
  getPanelSections({ threads, remarks: [], drafts: [], isTheirs: false }).flatMap(
    ({ key, entries }) =>
      isPileSection(key)
        ? entries.flatMap((entry) =>
            entry.kind === 'thread' && !isHandled(entry.thread)
              ? [{ id: entry.thread.id, section: key }]
              : [],
          )
        : [],
  )

const byId = (threads: ReviewThread[]) => new Map(threads.map((thread) => [thread.id, thread]))

/** How many threads in the pile still need the reviewer. */
const countLeft = (pile: Pile, threads: ReviewThread[]) => {
  const found = byId(threads)

  return pile.filter((entry) => !isHandled(found.get(entry.id))).length
}

/** A settled thread is one grey line in the scroll, which the cursor passes over. */
const isStop = (thread: ReviewThread | undefined) =>
  thread !== undefined && !thread.isSettled && thread.state !== 'removed'

const getStops = (pile: Pile, threads: ReviewThread[]) => {
  const found = byId(threads)

  return pile.filter((entry) => isStop(found.get(entry.id)))
}

/** The first thread the reviewer has not handled, where the threads view opens. */
const getFirstOpen = (pile: Pile, threads: ReviewThread[]) => {
  const found = byId(threads)

  return pile.find((entry) => !isHandled(found.get(entry.id)))?.id ?? null
}

/** The thread `offset` cards away from `at`; null past either end. */
const stepThread = (
  pile: Pile,
  { threads, at, offset }: { threads: ReviewThread[]; at: string | null; offset: number },
) => {
  const stops = getStops(pile, threads)

  if (at === null) {
    return (offset > 0 ? stops[0] : stops.at(-1))?.id ?? null
  }

  const ids = pile.map((entry) => entry.id)
  const from = ids.indexOf(at)
  const after = stops.filter((entry) => ids.indexOf(entry.id) > from)
  const before = stops.filter((entry) => ids.indexOf(entry.id) < from)
  const next = offset > 0 ? after[offset - 1] : before.at(offset)

  return next?.id ?? null
}

/**
 * `]` goes to the first card of the next section; `[` to the first of this section, or of the one
 * before when the cursor is already there.
 */
const stepSection = (
  pile: Pile,
  { threads, at, offset }: { threads: ReviewThread[]; at: string | null; offset: number },
) => {
  const stops = getStops(pile, threads)
  const sections = [...new Set(stops.map((entry) => entry.section))]
  const here = pile.find((entry) => entry.id === at)?.section ?? sections[0]
  const index = here === undefined ? -1 : sections.indexOf(here)

  const firstOf = (section: PileSection | undefined) =>
    stops.find((entry) => entry.section === section)?.id ?? null

  if (offset > 0) {
    return firstOf(sections[index + 1]) ?? at
  }

  const top = firstOf(here)

  return top !== at && top !== null ? top : (firstOf(sections[index - 1]) ?? at)
}

/** The section each pile thread stood in when the page turned, for the panel to keep it there. */
const getPileSections = (pile: Pile | null) =>
  pile === null ? undefined : new Map(pile.map((entry) => [entry.id, entry.section]))

export {
  countLeft,
  getFirstOpen,
  getPileSections,
  isHandled,
  isPileSection,
  makePile,
  stepSection,
  stepThread,
}

export type { Pile, PileEntry, PileSection }
