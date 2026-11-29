import type { RefObject } from 'react'

import { useWindowEvent } from '@/hooks/use-window-event'
import { isTyping } from '@/lib/shortcuts'

import { THREADS_KEYS } from './use-review-keys'

interface ThreadsKeysInput {
  isOn: boolean
  isZoomed: boolean
  isDialogOpen: boolean
  paneRef: RefObject<HTMLElement | null>
  keys: ReadonlyMap<string, (event: KeyboardEvent) => void>
}

const isModified = (event: KeyboardEvent) => event.metaKey || event.ctrlKey || event.altKey

const isForThreads = (event: KeyboardEvent, input: ThreadsKeysInput) =>
  input.isOn &&
  THREADS_KEYS.has(event.key) &&
  !input.isDialogOpen &&
  !isModified(event) &&
  !isTyping(event.target) &&
  (input.isZoomed || input.paneRef.current?.contains(document.activeElement) === true)

/** The threads view answers its keys while the review holds the focus and nothing is typed. */
const useThreadsKeys = (input: ThreadsKeysInput) => {
  useWindowEvent('keydown', (event) => {
    const press = input.keys.get(event.key)

    if (press !== undefined && isForThreads(event, input)) {
      event.preventDefault()
      press(event)
    }
  })
}

export { useThreadsKeys }
