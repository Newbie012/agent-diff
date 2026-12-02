import { useState } from 'react'

import { readDraft, writeDraft } from '@/lib/draft-store'
import { insertPastedText } from '@/lib/paste-text'

interface Kept {
  draftKey?: string | undefined
  initialText?: string | undefined
}

const readKept = ({ draftKey, initialText = '' }: Kept) => {
  const kept = draftKey === undefined ? '' : readDraft(draftKey)

  return kept === '' ? initialText : kept
}

/**
 * The text of a comment box, kept under `draftKey` while it is typed. Sending keeps it until adiff
 * has it: a send that fails leaves the text in the box and in the kept draft, to send again.
 */
const useComposer = (handleSubmit: (body: string) => Promise<boolean>, kept: Kept = {}) => {
  const [text, setText] = useState(() => readKept(kept))
  const { draftKey } = kept

  const keepText = (next: string) => {
    setText(next)

    if (draftKey !== undefined) {
      writeDraft(draftKey, next)
    }
  }

  const [isSending, setIsSending] = useState(false)
  const body = text.trim()
  const canSend = body !== '' && !isSending

  const submit = async () => {
    if (!canSend) {
      return
    }

    setIsSending(true)

    const isSent = await handleSubmit(body)

    setIsSending(false)

    if (isSent) {
      keepText('')
    }
  }

  return { text, setText: keepText, canSend, isSending, submit, paste: insertPastedText }
}

export { useComposer }
