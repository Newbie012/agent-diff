import { createFileRoute } from '@tanstack/react-router'

import { readReviewImage } from '@/lib/review-image.server'

const NOT_FOUND = 404

const readRequest = (url: URL) => {
  const query = url.searchParams
  const side = query.get('side') === 'old' ? 'old' : 'new'

  return {
    place: query.get('place') ?? '',
    branch: query.get('branch') ?? '',
    side,
    file: query.get('file') ?? '',
    sha: query.get('sha') ?? '',
  } as const
}

export const Route = createFileRoute('/review/image')({
  server: {
    handlers: {
      GET: ({ request }) => {
        try {
          const image = readReviewImage(readRequest(new URL(request.url)))

          if (image === null) {
            return new Response(null, { status: NOT_FOUND })
          }

          return new Response(new Uint8Array(image.bytes), {
            headers: {
              'content-type': image.type,
              'cache-control': 'no-cache',
              'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
              'x-content-type-options': 'nosniff',
            },
          })
        } catch {
          return new Response(null, { status: NOT_FOUND })
        }
      },
    },
  },
})
