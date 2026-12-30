import { writeDraft } from '@/lib/draft-store'
import { toRefText } from '@/lib/threads'

import type { FileSelection } from './diff-row'

type Picked = FileSelection['lines']

/** What is typed is kept per file and lines, so it never comes back on other lines. */
const getDraftKey = (path: string | undefined, picked: Picked) =>
  picked === undefined || picked === null
    ? `new:${path ?? ''}`
    : `new:${path ?? ''}:${toRefText(picked.from)}-${toRefText(picked.to)}`

/** The new comment's box, wherever it is drawn, for the lines it was opened on. */
const getNewCommentForm = (selection: FileSelection, picked: Picked) => {
  const draftKey = getDraftKey(selection.path, picked)

  return {
    draftKey,
    isTheirs: selection.isTheirs,
    isFocused: true,
    // Cancelling drops what was typed: it was not meant for any other lines.
    onCancel: () => {
      writeDraft(draftKey, '')
      selection.handleCancel()
    },
    onSubmit: selection.handlePost,
    placeholder: selection.isTheirs ? 'Draft for author or @agent…' : 'Comment on these lines',
    submitLabel: 'Comment',
  }
}

export { getNewCommentForm }
export type { Picked }
