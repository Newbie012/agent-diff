import { useState } from 'react'

import { readDraft, writeDraft } from '@/lib/draft-store'
import { insertPastedText } from '@/lib/paste-text'

const useComposer = (handleSubmit: (body: string) => Promise<void>, draftKey?: string) => {
  const [text, setText] = useState(() => (draftKey === undefined ? '' : readDraft(draftKey)))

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
    await handleSubmit(body)
    setIsSending(false)
    keepText('')
  }

  return { text, setText: keepText, canSend, submit, paste: insertPastedText }
}

export { useComposer }
