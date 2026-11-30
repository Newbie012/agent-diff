import { useCallback, useEffect, useState } from 'react'

import type { AgentId } from '@/lib/agents'
import { hearListener } from '@/lib/listener-feed'
import {
  loadListener,
  saveAgentSettings,
  startHeadless,
  stopHeadless,
} from '@/lib/listener.functions'

type Listener = Awaited<ReturnType<typeof loadListener>>

/** The stream sends what `loadListener` answers; a shape that is not that is dropped. */
const isListener = (value: unknown): value is Listener =>
  typeof value === 'object' && value !== null && 'agents' in value && 'takenLately' in value

const isSame = (one: Listener | null, other: Listener) =>
  JSON.stringify(one) === JSON.stringify(other)

/**
 * Who is answering a review: read once as the review opens and after each act, then as the review's
 * event stream sends it, which it does only when it changed.
 */
export const useReviewListener = (target: { place: string; branch: string }) => {
  const [listener, setListener] = useState<Listener | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const { place, branch } = target

  const refresh = useCallback(async () => {
    try {
      const next = await loadListener({ data: { place, branch } })

      // The pane rerenders on a new answer, so an unchanged one keeps the old.
      setListener((was) => (isSame(was, next) ? was : next))
    } catch {
      setListener(null)
    }
  }, [place, branch])

  useEffect(() => {
    const showing = { isCurrent: true }

    const load = async () => {
      const next = await loadListener({ data: { place, branch } })

      if (showing.isCurrent) {
        setListener((was) => was ?? next)
      }
    }

    void load()

    const stop = hearListener(`${place}|${branch}`, (data) => {
      const next: unknown = JSON.parse(data)

      if (isListener(next)) {
        setListener((was) => (isSame(was, next) ? was : next))
      }
    })

    return () => {
      showing.isCurrent = false
      stop()
    }
  }, [place, branch])

  const act = async (run: () => Promise<{ ok: boolean; error?: string | null }>) => {
    setIsBusy(true)
    setFailure(null)

    try {
      const done = await run()

      setFailure(done.ok ? null : (done.error ?? 'It did not start'))
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error))
    } finally {
      await refresh()
      setIsBusy(false)
    }
  }

  return {
    branch,
    listener,
    failure,
    isBusy,
    handleStart: (agent?: AgentId) => act(() => startHeadless({ data: { place, branch, agent } })),
    handleStop: () => act(() => stopHeadless({ data: { place, branch } })),
    handleSave: (settings: { agent: AgentId; headless?: string; interactive?: string }) =>
      act(() => saveAgentSettings({ data: settings })),
  }
}

export type { Listener }
