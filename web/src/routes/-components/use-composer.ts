import { useState } from 'react'

import { readDraft, writeDraft } from '@/lib/draft-store'
import { insertPastedText } from '@/lib/paste-text'

type Reader = 'agent' | 'author'

const AGENT = /^@agent[,:]?(?:\s+|$)/iu

interface Kept {
  isTheirs?: boolean
  draftKey?: string | undefined
  initialText?: string | undefined
}

const getReader = (message: string, isTheirs = false): Reader | undefined => {
  if (!isTheirs) {
    return undefined
  }

  return AGENT.test(message) ? 'agent' : 'author'
}

const readKept = ({ draftKey, initialText = '' }: Kept) => {
  const kept = draftKey === undefined ? '' : readDraft(draftKey)

  return kept === '' ? initialText : kept
}

/**
 * The text of a comment box, kept under `draftKey` while it is typed. Sending keeps it until adiff
 * has it: a send that fails leaves the text in the box and in the kept draft, to send again.
 */
const useComposer = (
  handleSubmit: (body: string, reader?: Reader) => Promise<boolean>,
  kept: Kept = {},
) => {
  const [text, setText] = useState(() => readKept(kept))
  const { draftKey } = kept

  const keepText = (next: string) => {
    setText(next)

    if (draftKey !== undefined) {
      writeDraft(draftKey, next)
    }
  }

  const [isSending, setIsSending] = useState(false)
  const message = text.trim()
  const reader = getReader(message, kept.isTheirs)
  const body = reader === 'agent' ? message.replace(AGENT, '') : message
  const canSend = body !== '' && !isSending

  const submit = async () => {
    if (!canSend) {
      return
    }

    setIsSending(true)

    const isSent = await handleSubmit(body, reader)

    setIsSending(false)

    if (isSent) {
      keepText('')
    }
  }

  return { text, reader, setText: keepText, canSend, isSending, submit, paste: insertPastedText }
}

export { useComposer }
export type { Reader }
