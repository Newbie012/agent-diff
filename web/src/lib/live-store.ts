import * as v from 'valibot'

import { getLive, saveAnswer } from './decks.functions.ts'
import type { LiveState } from './live-schema.ts'
import { createReads, readNewest } from './newest-read.ts'
import type { Reads } from './newest-read.ts'

const PENDING_KEY = 'review-deck-pending-answers'

const pendingSchema = v.object({ choice: v.nullable(v.string()), note: v.string() })

type Pending = v.InferOutput<typeof pendingSchema>

const states = new Map<string, LiveState>()
const reads = new Map<string, Reads>()
const listeners = new Map<string, Set<() => void>>()

const notify = (deck: string) => {
  listeners.get(deck)?.forEach((listener) => {
    listener()
  })
}

const setLive = (deck: string, state: LiveState) => {
  states.set(deck, state)
  notify(deck)
}

const seedLive = (deck: string, state: LiveState) => {
  if (!states.has(deck)) {
    states.set(deck, state)
  }
}

const subscribeLive = (deck: string, listener: () => void) => {
  const set = listeners.get(deck) ?? new Set()

  set.add(listener)
  listeners.set(deck, set)

  return () => {
    set.delete(listener)
  }
}

const readPending = (): Record<string, Pending> => {
  try {
    const parsed = v.safeParse(
      v.record(v.string(), pendingSchema),
      JSON.parse(localStorage.getItem(PENDING_KEY) ?? '{}'),
    )

    return parsed.success ? parsed.output : {}
  } catch {
    return {}
  }
}

const writePending = (pending: Record<string, Pending>) => {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending))

    return true
  } catch {
    return false
  }
}

const getPendingKey = (deck: string, point: string) => `${deck}/${point}`

const sendAnswer = async (deck: string, point: string, pick: Pending) => {
  const key = getPendingKey(deck, point)

  writePending({ ...readPending(), [key]: pick })

  const answer = await saveAnswer({ data: { deck, point, ...pick } })
  const { [key]: _sent, ...rest } = readPending()
  const current = states.get(deck)

  writePending(rest)

  if (current) {
    setLive(deck, { ...current, answers: { ...current.answers, [point]: answer } })
  }

  return answer
}

const resendPending = async (deck: string, state: LiveState) => {
  const prefix = `${deck}/`

  const unsent = Object.entries(readPending()).filter(
    ([key, pick]) =>
      key.startsWith(prefix) && state.answers[key.slice(prefix.length)]?.choice !== pick.choice,
  )

  await Promise.all(unsent.map(([key, pick]) => sendAnswer(deck, key.slice(prefix.length), pick)))
}

const getReads = (deck: string) => {
  const found = reads.get(deck) ?? createReads()

  reads.set(deck, found)

  return found
}

const refreshLive = async (deck: string) => {
  const next = await readNewest(getReads(deck), () => getLive({ data: { deck } }))

  if (next === null) {
    return false
  }

  const previous = states.get(deck)

  setLive(deck, next)
  await resendPending(deck, next)

  return previous !== undefined && previous.stamp !== next.stamp
}

const getLiveSnapshot = (deck: string) => states.get(deck)

export { getLiveSnapshot, refreshLive, seedLive, sendAnswer, setLive, subscribeLive }
