import type { RefObject } from 'react'

import { isPhone } from '@/hooks/use-is-phone'
import { useOnShown } from '@/hooks/use-on-shown'
import { useWindowEvent } from '@/hooks/use-window-event'
import { getEntryKey, isReadInPanel } from '@/lib/review-panel'
import type { PanelEntry } from '@/lib/review-panel'
import type { ReviewThread } from '@/lib/view-types'

import type { PanelState, ReviewPanelProps } from './use-panel'

const getStep = (flat: PanelEntry[], state: PanelState) => {
  const at = flat.findIndex((entry) => getEntryKey(entry) === state.list.cursor)

  return (offset: number) => {
    const next = flat[Math.min(flat.length - 1, Math.max(0, at === -1 ? 0 : at + offset))]

    if (next !== undefined) {
      state.go(next, state.list.open !== null && isReadInPanel(next))
    }
  }
}

interface KeysInput {
  flat: PanelEntry[]
  state: PanelState
  props: ReviewPanelProps
  settle: (thread: ReviewThread) => void
}

const getCurrent = ({ flat, state }: KeysInput) =>
  flat.find((entry) => getEntryKey(entry) === state.list.cursor)

const getCurrentThread = (input: KeysInput) => {
  const found = getCurrent(input)

  return found?.kind === 'thread' ? found.thread : null
}

/** `↵` opens a thread with no line here, and takes the keys to the card of one on a line. */
const enter = (input: KeysInput) => {
  const current = getCurrent(input)

  if (current === undefined) {
    return
  }

  input.state.go(current, true)

  if (!isReadInPanel(current) && current.kind === 'thread') {
    input.props.onLeave()
  }
}

const getPanelKeys = (input: KeysInput) => {
  const step = getStep(input.flat, input.state)
  const current = getCurrentThread(input)
  const { state, props } = input

  return new Map<string, () => void>([
    [
      'j',
      () => {
        step(1)
      },
    ],
    [
      'ArrowDown',
      () => {
        step(1)
      },
    ],
    [
      'k',
      () => {
        step(-1)
      },
    ],
    [
      'ArrowUp',
      () => {
        step(-1)
      },
    ],
    [
      'Enter',
      () => {
        enter(input)
      },
    ],
    [
      'Escape',
      () => {
        if (state.list.open === null) {
          props.onLeave()
        } else {
          state.setList({ ...state.list, open: null })
        }
      },
    ],
    [
      'd',
      () => {
        if (current !== null) {
          input.settle(current)
        }
      },
    ],
    [
      'X',
      () => {
        if (current !== null) {
          void props.acts.remove(current)
        }
      },
    ],
  ])
}

const isModified = (event: KeyboardEvent) => event.metaKey || event.ctrlKey || event.altKey

const isTypingIn = (target: EventTarget | null) =>
  target instanceof Element && target.closest('textarea, input, [contenteditable]') !== null

/** The panel answers its keys while it holds the focus; `a` gives it the focus when it opens. */
const usePanelKeys = (panelRef: RefObject<HTMLElement | null>, input: KeysInput) => {
  useWindowEvent('keydown', (event) => {
    const panel = panelRef.current
    const press = getPanelKeys(input).get(event.key)

    // The threads view answers these keys itself, for the scroll and the panel at once.
    if (
      press === undefined ||
      input.props.threads !== undefined ||
      panel?.contains(document.activeElement) !== true ||
      isModified(event) ||
      isTypingIn(event.target)
    ) {
      return
    }

    event.preventDefault()
    press()
  })

  useOnShown('panel', () => {
    if (!isPhone()) {
      panelRef.current?.focus({ preventScroll: true })
    }
  })

  useOnShown(input.state.list.open ?? '', () => {
    requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector('[data-open-card]')
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  })
}

export { usePanelKeys }
export type { KeysInput }
