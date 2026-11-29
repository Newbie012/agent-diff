import type { ClipboardEvent } from 'react'

type TextField = HTMLInputElement | HTMLTextAreaElement

const insertPastedText = (event: ClipboardEvent<TextField>) => {
  const text = event.clipboardData.getData('text/plain')

  if (text === '') {
    return
  }

  event.preventDefault()

  // oxlint-disable-next-line typescript/no-deprecated -- insertText is the only way to insert text that the browser's undo still covers
  if (document.execCommand('insertText', false, text)) {
    return
  }

  const field = event.currentTarget
  const end = field.value.length

  field.setRangeText(text, field.selectionStart ?? end, field.selectionEnd ?? end, 'end')
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

export { insertPastedText }
