import { useEffect, useRef, useState } from 'react'

export const useLoaded = <Value>(load: () => Promise<Value>, key: string): Value | null => {
  const [loaded, setLoaded] = useState<{ key: string; value: Value } | null>(null)
  const latest = useRef(load)

  useEffect(() => {
    latest.current = load
  })

  useEffect(() => {
    const showing = { isCurrent: true }

    const read = async () => {
      const value = await latest.current()

      if (showing.isCurrent) {
        setLoaded({ key, value })
      }
    }

    void read()

    return () => {
      showing.isCurrent = false
    }
  }, [key])

  return loaded?.key === key ? loaded.value : null
}
