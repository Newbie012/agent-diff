import { useSyncExternalStore } from 'react'

import { getOpenGroups, getServerOpenGroups, subscribeOpenGroups } from '@/lib/open-groups-store'

export const useOpenGroups = () =>
  useSyncExternalStore(subscribeOpenGroups, getOpenGroups, getServerOpenGroups)
