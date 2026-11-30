import { createFileRoute } from '@tanstack/react-router'

import { BUILD_ID } from '@/lib/build-id'

export const Route = createFileRoute('/build-id')({
  server: {
    handlers: {
      GET: () => Response.json({ id: BUILD_ID }, { headers: { 'cache-control': 'no-store' } }),
    },
  },
})
