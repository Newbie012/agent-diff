import { useLayoutEffect, useRef } from 'react'

/** Runs before the browser paints a render in which any of the values changed. */
export const useChangedBeforePaint = (values: readonly unknown[], onChange: () => void) => {
  const last = useRef(values)

  useLayoutEffect(() => {
    const isChanged =
      values.length !== last.current.length ||
      values.some((value, at) => !Object.is(value, last.current[at]))

    last.current = values

    if (isChanged) {
      onChange()
    }
  })
}
