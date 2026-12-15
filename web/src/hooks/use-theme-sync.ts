import { useEffect } from 'react'

import { useToast } from '@/components/ui/toast'
import { getAppearance, receiveAppearance, subscribeEdits } from '@/lib/appearance'
import type { Edit } from '@/lib/appearance'
import { syncTheme } from '@/lib/theme.functions'

const REFRESH_MS = 30_000
const EDIT_MS = 80

const exchange = async (edit: Edit | undefined) => {
  const result = await syncTheme({ data: edit ?? { action: 'show' } })

  if (result !== null && !result.configured && Object.keys(getAppearance()).length > 0) {
    return syncTheme({ data: { action: 'seed', values: getAppearance() } })
  }

  return result
}

/** Serialize writes and coalesce slider movements. A read that overlaps an edit cannot undo it. */
const makeQueue = (onError: () => void) => {
  const pending = new Map<string, Edit>()

  const state = {
    busy: false,
    stopped: false,
    again: false,
    failed: false,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  }

  const send = async () => {
    const entry = pending.entries().next().value

    if (entry !== undefined) {
      pending.delete(entry[0])
    }

    const result = await exchange(entry?.[1])

    if (result === null) {
      state.stopped = true
    } else if (!state.stopped && pending.size === 0) {
      receiveAppearance(result.values)
    }

    state.failed = false
  }

  const refresh = () => {
    if (state.stopped || (document.hidden && pending.size === 0)) {
      return
    }

    if (state.busy) {
      state.again = true

      return
    }

    state.again = false
    state.busy = true
    void flush()
  }

  const schedule = () => {
    clearTimeout(state.timer)
    state.timer = setTimeout(refresh, EDIT_MS)
  }

  const flush = async () => {
    try {
      await send()
    } catch {
      if (!state.failed && !state.stopped) {
        onError()
      }

      state.failed = true
    } finally {
      state.busy = false

      if (!state.stopped && (pending.size > 0 || state.again)) {
        schedule()
      }
    }
  }

  const edit = (change: Edit) => {
    if (change.key === undefined) {
      pending.clear()
    }

    pending.set(change.key ?? '', change)
    schedule()
  }

  const stop = () => {
    state.stopped = true
    clearTimeout(state.timer)
  }

  return { edit, refresh, stop }
}

const connect = (onError: () => void) => {
  const queue = makeQueue(onError)
  const unsubscribe = subscribeEdits(queue.edit)
  const interval = setInterval(queue.refresh, REFRESH_MS)

  globalThis.addEventListener('adiff-theme', queue.refresh)
  document.addEventListener('visibilitychange', queue.refresh)
  queue.refresh()

  return () => {
    queue.stop()
    unsubscribe()
    clearInterval(interval)
    globalThis.removeEventListener('adiff-theme', queue.refresh)
    document.removeEventListener('visibilitychange', queue.refresh)
  }
}

export const ThemeSync = () => {
  const { add } = useToast()

  useEffect(
    () =>
      connect(() => {
        add({ title: 'Could not sync the theme with adiff' })
      }),
    [add],
  )

  return null
}
