import { useEffect } from 'react'

import { markViewed } from '@/lib/viewed-store'

export const useMarkViewed = (point: string, latest: string) => {
  useEffect(() => {
    markViewed(point, latest)
  }, [point, latest])
}
