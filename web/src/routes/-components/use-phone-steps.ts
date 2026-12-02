import { useRef, useState } from 'react'
import type { RefObject } from 'react'

import { useEdgeBack } from '@/hooks/use-edge-back'
import { isPhone } from '@/hooks/use-is-phone'
import { useWindowEvent } from '@/hooks/use-window-event'

import {
  getBackStep,
  getStep,
  isSameStep,
  isStepBack,
  readEntry,
  readShownEntry,
  showStep,
  takeStep,
} from './phone-steps'
import type { ReviewState } from './review-state'
import type { PhoneSteps } from './use-review-model'

type Entry = PhoneSteps['entry']
type Turn = PhoneSteps['turn']

interface Batch {
  from: ReviewState
  to: ReviewState
}

const isDrawnByBrowser = (event: PopStateEvent) =>
  'hasUAVisualTransition' in event && event.hasUAVisualTransition

const getTurn = (from: ReviewState, to: ReviewState, entry: Entry): Turn | null => {
  if (getStep(from).view === getStep(to).view) {
    return null
  }

  return isStepBack(from, to, entry) ? 'back' : 'forward'
}

/** Gathers the steps of one task, and gives history the whole of it once the task is done. */
const gather = (
  batch: RefObject<Batch | null>,
  step: Batch,
  onTaken: (entry: NonNullable<Entry>) => void,
) => {
  if (batch.current !== null) {
    batch.current.to = step.to

    return
  }

  batch.current = step

  queueMicrotask(() => {
    const taken = batch.current

    batch.current = null

    const entry = taken === null ? null : takeStep(taken.from, taken.to)

    if (entry !== null) {
      onTaken(entry)
    }
  })
}

/** A popped entry made after the one shown is a step forward: its step back is the shown one. */
const getPoppedTurn = (event: PopStateEvent, isAfter: boolean): Turn => {
  if (isDrawnByBrowser(event)) {
    return 'still'
  }

  return isAfter ? 'forward' : 'back'
}

/**
 * On a phone every step the reader takes (a file's diff, the review panel, a sheet) is a history
 * entry, so the browser's back and forward, Android's back and Safari's edge swipe walk the
 * review's own steps. The URL stays the review's link. The steps of one task go to history
 * together, so a sheet that closes as it opens a file is one step.
 */
const usePhoneSteps = (state: ReviewState, setState: (next: ReviewState) => void) => {
  const [turn, setTurn] = useState<Turn>('still')
  const [entry, setEntry] = useState<Entry>(readShownEntry)
  const batch = useRef<Batch | null>(null)

  useWindowEvent('popstate', (event) => {
    const popped = readEntry(event.state)

    setEntry(popped)

    if (popped === null || isSameStep(popped.step, getStep(state))) {
      return
    }

    if (popped.step.view !== getStep(state).view) {
      setTurn(getPoppedTurn(event, isSameStep(popped.behind, getStep(state))))
    }

    setState(showStep(state, popped.step))
  })

  return {
    turn,
    entry,
    setState: (asked: ReviewState) => {
      if (isPhone()) {
        const from = batch.current?.to ?? state

        setTurn((shown) => getTurn(from, asked, entry) ?? shown)
        gather(batch, { from: state, to: asked }, setEntry)
      }

      setState(asked)
    },
  }
}

/**
 * The way back on a phone: the header's back button and the home-screen app's edge swipe go to
 * the step history holds behind, and a step popped from history drops a half-made selection.
 */
const usePhoneBack = (
  {
    state,
    setState,
    steps,
  }: { state: ReviewState; setState: (next: ReviewState) => void; steps: PhoneSteps },
  onLeave: () => void,
) => {
  const back = getBackStep(state, steps.entry)
  const { view } = getStep(state)

  const handleBack = () => {
    onLeave()
    setState(showStep(state, back))
  }

  useWindowEvent('popstate', onLeave)

  const backRef = useEdgeBack(
    view === 'files' || back.view === view ? null : { shown: view, back: back.view },
    handleBack,
  )

  return { backTo: back.view === view ? null : back.view, handleBack, backRef }
}

export { usePhoneBack, usePhoneSteps }
