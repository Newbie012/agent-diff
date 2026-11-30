import { createCsrfMiddleware, createStart } from '@tanstack/react-start'

/**
 * The page's origin names the host the browser asked for. The request's own URL may not: portless
 * starts the server on 127.0.0.1, so a phone opening it by LAN address has an origin the URL never
 * matches. A cross-site page cannot set `Host`, so it is as safe to match.
 */
const isSameHost = (origin: string, { request }: { request: Request }) => {
  try {
    return new URL(origin).host === request.headers.get('host')
  } catch {
    return false
  }
}

const sameOrigin = createCsrfMiddleware({
  filter: (context) => context.handlerType === 'serverFn',
  origin: isSameHost,
})

export const startInstance = createStart(() => ({ requestMiddleware: [sameOrigin] }))
