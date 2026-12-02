import { useCallback } from 'react'

/**
 * A ref for what a sheet's body scrolls: each time `newest` changes, the body scrolls to its end,
 * so the newest message is in view when the sheet opens and when a message is added.
 */
const useNewestInView = (newest: string) =>
  useCallback(
    (node: HTMLElement | null) => {
      const body = node?.closest<HTMLElement>('[data-slot="dialog-body"]')

      if (body !== null && body !== undefined && body.dataset['newest'] !== newest) {
        body.dataset['newest'] = newest
        body.scrollTop = body.scrollHeight
      }
    },
    [newest],
  )

export { useNewestInView }
