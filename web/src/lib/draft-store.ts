/**
 * What the reviewer is typing, kept outside the comment box. The diff redraws while an agent
 * changes files, and a box that is drawn again would otherwise start empty. Kept for the tab in
 * sessionStorage too, so a reload keeps it.
 */
const PREFIX = 'review-draft|'
const drafts = new Map<string, string>()

const readDraft = (key: string) => {
  const held = drafts.get(key)

  if (held !== undefined) {
    return held
  }

  try {
    return sessionStorage.getItem(PREFIX + key) ?? ''
  } catch {
    return ''
  }
}

const writeDraft = (key: string, text: string) => {
  drafts.set(key, text)

  try {
    if (text === '') {
      sessionStorage.removeItem(PREFIX + key)
    } else {
      sessionStorage.setItem(PREFIX + key, text)
    }
  } catch {
    // Kept for this page only.
  }
}

export { readDraft, writeDraft }
