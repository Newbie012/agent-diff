import { useSyncExternalStore } from 'react'

import {
  getReviewPrefs,
  getServerReviewPrefs,
  subscribeReviewPrefs,
} from '@/lib/review-prefs-store'

export const useReviewPrefs = () =>
  useSyncExternalStore(subscribeReviewPrefs, getReviewPrefs, getServerReviewPrefs)
