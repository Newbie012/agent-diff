import { useSyncExternalStore } from 'react'

/** Below Tailwind's `md`: the width the review page lays out one screen at a time, as on a phone. */
const PHONE_QUERY = '(max-width: 767px)'

const isPhone = () => 'matchMedia' in globalThis && globalThis.matchMedia(PHONE_QUERY).matches

const subscribe = (onChange: () => void) => {
  const query = globalThis.matchMedia(PHONE_QUERY)

  query.addEventListener('change', onChange)

  return () => {
    query.removeEventListener('change', onChange)
  }
}

/** False on the server and in the first render after it, so the page hydrates as it was drawn. */
const useIsPhone = () => useSyncExternalStore(subscribe, isPhone, () => false)

export { isPhone, useIsPhone }
