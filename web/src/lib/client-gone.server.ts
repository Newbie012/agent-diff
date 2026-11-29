import { defineMiddleware } from 'nitro'

/** The status nginx gives a request the client closed: nobody reads it, but logs can name it. */
const CLIENT_CLOSED = 499

/**
 * A browser closes requests all the time: it navigates, reloads, or drops a page load or a server
 * call it no longer wants. TanStack Start then rethrows the request's abort reason, Node's `aborted`
 * error, and h3 logs any error it was not handed as an HTTP error as an unhandled 500. A request the
 * client closed is not a server error, so it ends here with an empty answer and no log.
 */
export default defineMiddleware(async (event, next) => {
  try {
    return await next()
  } catch (error) {
    if (event.req.signal.aborted) {
      return new Response(null, { status: CLIENT_CLOSED })
    }

    throw error
  }
})
