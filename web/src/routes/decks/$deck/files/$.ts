import { createFileRoute } from '@tanstack/react-router'

import { readDeckFile } from '@/lib/deck-media.server'

const NOT_FOUND = 404
const PARTIAL = 206
const UNSATISFIABLE = 416
const RANGE = /^bytes=(?<start>\d*)-(?<end>\d*)$/u

const getRange = (header: string | null, size: number) => {
  const match = header === null ? null : RANGE.exec(header)

  if (!match?.groups) {
    return null
  }

  const { start = '', end = '' } = match.groups
  const first = start === '' ? Math.max(0, size - Number(end)) : Number(start)
  const last = start !== '' && end !== '' ? Math.min(Number(end), size - 1) : size - 1

  return { first, last }
}

const toResponse = (file: { bytes: Buffer; type: string }, rangeHeader: string | null) => {
  const size = file.bytes.length

  const headers = {
    'content-type': file.type,
    'cache-control': 'no-cache',
    'accept-ranges': 'bytes',
  }

  const range = getRange(rangeHeader, size)

  if (range === null) {
    return new Response(new Uint8Array(file.bytes), { headers })
  }

  if (range.first > range.last || range.first >= size) {
    return new Response(null, {
      status: UNSATISFIABLE,
      headers: { 'content-range': `bytes */${String(size)}` },
    })
  }

  return new Response(new Uint8Array(file.bytes.subarray(range.first, range.last + 1)), {
    status: PARTIAL,
    headers: {
      ...headers,
      'content-range': `bytes ${String(range.first)}-${String(range.last)}/${String(size)}`,
    },
  })
}

export const Route = createFileRoute('/decks/$deck/files/$')({
  server: {
    handlers: {
      GET: ({ params, request }) => {
        const prefix = `/decks/${params.deck}/files/`
        const { pathname } = new URL(request.url)
        const file = readDeckFile(params.deck, decodeURIComponent(pathname.slice(prefix.length)))

        if (file === null) {
          return new Response(null, { status: NOT_FOUND })
        }

        return toResponse(file, request.headers.get('range'))
      },
    },
  },
})
