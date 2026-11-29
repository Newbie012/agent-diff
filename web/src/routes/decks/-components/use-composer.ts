import { useState } from 'react'

import { readDraft, writeDraft } from '@/lib/draft-store'
import { newId } from '@/lib/new-id'
import { getPastedImages, toImageToken, uploadPasted } from '@/lib/paste-images'
import { insertPastedText } from '@/lib/paste-text'

interface Attachment {
  id: string
  preview: string
  path: string | null
  hasFailed: boolean
}

const toAttachment = (file: File): Attachment => ({
  id: newId(),
  preview: URL.createObjectURL(file),
  path: null,
  hasFailed: false,
})

const toBody = (text: string, attachments: Attachment[]) =>
  [
    text.trim(),
    ...attachments.flatMap((attachment) =>
      attachment.path === null ? [] : [toImageToken(attachment.path)],
    ),
  ]
    .filter((part) => part !== '')
    .join('\n\n')

const useAttachments = (deck: string) => {
  const [attachments, setAttachments] = useState<Attachment[]>([])

  const update = (id: string, change: Partial<Attachment>) => {
    setAttachments((previous) =>
      previous.map((attachment) =>
        attachment.id === id ? { ...attachment, ...change } : attachment,
      ),
    )
  }

  const upload = async (file: File, attachment: Attachment) => {
    try {
      update(attachment.id, { path: await uploadPasted(deck, file) })
    } catch {
      update(attachment.id, { hasFailed: true })
    }
  }

  const add = (files: File[]) => {
    const added = files.map((file) => ({ file, attachment: toAttachment(file) }))

    setAttachments((previous) => [...previous, ...added.map(({ attachment }) => attachment)])

    for (const { file, attachment } of added) {
      void upload(file, attachment)
    }
  }

  const remove = (id: string) => {
    setAttachments((previous) => previous.filter((attachment) => attachment.id !== id))
  }

  const clear = () => {
    setAttachments([])
  }

  return { attachments, add, remove, clear }
}

const isUploading = (attachments: Attachment[]) =>
  attachments.some((attachment) => attachment.path === null && !attachment.hasFailed)

const useComposer = (
  deck: string,
  handleSubmit: (body: string) => Promise<void>,
  draftKey?: string,
) => {
  const [text, setText] = useState(() => (draftKey === undefined ? '' : readDraft(draftKey)))

  const keepText = (next: string) => {
    setText(next)

    if (draftKey !== undefined) {
      writeDraft(draftKey, next)
    }
  }

  const [isSending, setIsSending] = useState(false)
  const { attachments, add, remove, clear } = useAttachments(deck)
  const body = toBody(text, attachments)
  const canSend = body !== '' && !isSending && !isUploading(attachments)

  const submit = async () => {
    if (!canSend) {
      return
    }

    setIsSending(true)
    await handleSubmit(body)
    setIsSending(false)
    keepText('')
    clear()
  }

  const paste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = getPastedImages(event.clipboardData)

    if (files.length === 0) {
      insertPastedText(event)

      return
    }

    event.preventDefault()
    add(files)
  }

  return { text, setText: keepText, attachments, remove, canSend, submit, paste }
}

export { useComposer }
export type { Attachment }
