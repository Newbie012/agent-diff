import type { PanelDraft, PanelRemark } from './review-panel.ts'

interface HeadlineInput {
  /** `comment list`'s counts; null from an adiff that does not answer them. */
  counts: { asked: number; unread: number } | null
  remarks: PanelRemark[]
  drafts: PanelDraft[]
  isTheirs: boolean
}

interface Headline {
  title: string
  rest: string
}

const say = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`

const isUndecided = (remark: PanelRemark) =>
  remark.state !== 'accepted' && remark.state !== 'dismissed'

const NOTHING: Headline = { title: 'Nothing needs you', rest: '' }

/** Somebody else's pull request: the remarks still to decide, then the notes held for the author. */
const getTheirs = (remarks: number, held: number): Headline => {
  if (remarks + held === 0) {
    return NOTHING
  }

  return {
    title: say(remarks, 'remark', 'remarks'),
    rest: held === 0 ? '' : `· ${say(held, 'note', 'notes')} held for the author`,
  }
}

/** Your branch: the questions waiting on you, then the answers to read, never added up. */
const getOwn = ({ asked, unread }: { asked: number; unread: number }): Headline => {
  const toRead = `${say(unread, 'answer', 'answers')} to read`

  if (asked > 0) {
    return { title: say(asked, 'question', 'questions'), rest: unread > 0 ? `· ${toRead}` : '' }
  }

  return unread > 0 ? { title: toRead, rest: '' } : NOTHING
}

/** The panel's top line, or null when adiff gave nothing to count from. */
const getHeadline = ({ counts, remarks, drafts, isTheirs }: HeadlineInput): Headline | null => {
  if (isTheirs) {
    return getTheirs(remarks.filter((remark) => isUndecided(remark)).length, drafts.length)
  }

  return counts === null ? null : getOwn(counts)
}

/**
 * The Review tab's badge: what only the reviewer can unblock. On your branch adiff's count of the
 * questions waiting on you; on somebody else's pull request the remarks still to decide.
 */
const getBadgeCount = ({ counts, remarks, isTheirs }: Omit<HeadlineInput, 'drafts'>) =>
  isTheirs ? remarks.filter((remark) => isUndecided(remark)).length : (counts?.asked ?? 0)

export { getBadgeCount, getHeadline }
export type { Headline }
