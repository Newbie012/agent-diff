import { useEffect, useSyncExternalStore } from 'react'

import { getPullKey, parsePullUrl } from '@/lib/pull-link'
import { getPullEntry, getServerPullEntry, requestPull, subscribePulls } from '@/lib/pull-store'

export const usePullState = (href: string) => {
  const ref = parsePullUrl(href)
  const key = ref === null ? '' : getPullKey(ref)

  const entry = useSyncExternalStore(
    subscribePulls,
    () => (key === '' ? undefined : getPullEntry(key)),
    getServerPullEntry,
  )

  useEffect(() => {
    const target = parsePullUrl(href)

    if (target !== null) {
      requestPull(target)
    }
  }, [href])

  return entry
}
