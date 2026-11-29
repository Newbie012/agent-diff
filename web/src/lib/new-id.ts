const HEX = 16
const BYTE_WIDTH = 2

/**
 * A random id for something the page holds before the server names it. Safari has
 * `crypto.randomUUID` only on https and localhost, so a phone that opens the page by its LAN
 * address over plain http gets random bytes instead, which every context has.
 */
const newId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(HEX)), (byte) =>
        byte.toString(HEX).padStart(BYTE_WIDTH, '0'),
      ).join('')

export { newId }
