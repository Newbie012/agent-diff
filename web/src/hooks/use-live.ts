import { useRouter } from '@tanstack/react-router'
import { useSyncExternalStore } from 'react'

import { useInterval } from '@/hooks/use-interval'
import { getPointVersion } from '@/lib/decks.functions'
import type { LiveState } from '@/lib/live-schema'
import { getLiveSnapshot, refreshLive, seedLive, subscribeLive } from '@/lib/live-store'
import type { PointView } from '@/lib/view-types'

const POLL_MS = 4000

export const useLiveState = (deck: string, initial: LiveState) => {
  seedLive(deck, initial)

  return useSyncExternalStore(
    (listener) => subscribeLive(deck, listener),
    () => getLiveSnapshot(deck) ?? initial,
    () => initial,
  )
}

export const useLive = (deck: string, initial: LiveState) => {
  const router = useRouter()

  const poll = async () => {
    if (await refreshLive(deck)) {
      await router.invalidate()
    }
  }

  useInterval(() => {
    void poll()
  }, POLL_MS)

  return useLiveState(deck, initial)
}

export const usePointRefresh = (deck: string, view: PointView) => {
  const router = useRouter()

  const poll = async () => {
    const stamp = await getPointVersion({ data: { deck, point: view.id } })

    if (stamp !== null && stamp !== view.stamp) {
      await router.invalidate()
    }
  }

  useInterval(() => {
    void poll()
  }, POLL_MS)
}
