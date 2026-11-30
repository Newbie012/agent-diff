import { useSyncExternalStore } from 'react'

import { getClock, getServerClock, subscribeClock } from '@/lib/clock-store'

export const useNow = () => useSyncExternalStore(subscribeClock, getClock, getServerClock)
