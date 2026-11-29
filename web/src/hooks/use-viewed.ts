import { useSyncExternalStore } from 'react'

import { getServerViewed, getViewedSnapshot, subscribeViewed } from '@/lib/viewed-store'

export const useViewed = () =>
  useSyncExternalStore(subscribeViewed, getViewedSnapshot, getServerViewed)
