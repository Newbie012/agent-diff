import { useEffect, useRef, useState } from 'react'

import type { CodePoint } from '@/lib/code-point'
import type { TypeHover } from '@/lib/type-hover'

const ASK_DELAY = 250
const CLOSE_DELAY = 120
const GAVE_UP_MS = 4500
const ASKS = 6

interface ShownHover {
  key: string
  hover: TypeHover
  anchor: CodePoint['anchor']
}

interface Asking {
  key: string
  timer: ReturnType<typeof setTimeout>
  controller: AbortController
}

interface Timers {
  asking: Asking | null
  closing: ReturnType<typeof setTimeout> | undefined
}

type LoadHover = (point: CodePoint, signal: AbortSignal) => Promise<TypeHover | null>

const stopAsking = (timers: Timers) => {
  clearTimeout(timers.asking?.timer)
  timers.asking?.controller.abort()
  timers.asking = null
}

const askUntilWarm = async (
  load: LoadHover,
  { point, signal, left = ASKS }: { point: CodePoint; signal: AbortSignal; left?: number },
): Promise<TypeHover | null> => {
  const started = performance.now()
  const hover = await load(point, signal)
  const isWarming = hover === null && performance.now() - started >= GAVE_UP_MS

  return isWarming && left > 1 && !signal.aborted
    ? askUntilWarm(load, { point, signal, left: left - 1 })
    : hover
}

const useTimers = () => {
  const timers = useRef<Timers>({ asking: null, closing: undefined })

  useEffect(() => {
    const { current } = timers

    return () => {
      clearTimeout(current.closing)
      stopAsking(current)
    }
  }, [])

  return {
    askingKey: () => timers.current.asking?.key,
    stopAsking: () => {
      stopAsking(timers.current)
    },
    startAsking: (asking: Asking) => {
      stopAsking(timers.current)
      timers.current.asking = asking
    },
    keepOpen: () => {
      clearTimeout(timers.current.closing)
    },
    closeAfter: (close: () => void) => {
      clearTimeout(timers.current.closing)
      timers.current.closing = setTimeout(close, CLOSE_DELAY)
    },
  }
}

export const useTypeHover = (load: LoadHover) => {
  const [shown, setShown] = useState<ShownHover | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const timers = useTimers()

  const closeSoon = () => {
    timers.closeAfter(() => {
      setIsOpen(false)
    })
  }

  const ask = async (point: CodePoint, controller: AbortController) => {
    try {
      const hover = await askUntilWarm(load, { point, signal: controller.signal })

      if (!controller.signal.aborted && hover !== null) {
        timers.keepOpen()
        setShown({ key: point.key, hover, anchor: point.anchor })
        setIsOpen(true)
      }
    } catch {
      setIsOpen(false)
    }
  }

  const startAsking = (point: CodePoint) => {
    const controller = new AbortController()

    const timer = setTimeout(() => {
      void ask(point, controller)
    }, ASK_DELAY)

    timers.startAsking({ key: point.key, timer, controller })
  }

  const isShowing = (point: CodePoint) => isOpen && point.key === shown?.key

  return {
    shown,
    isOpen,
    handleEnter: timers.keepOpen,
    point: (next: CodePoint | null) => {
      if (next !== null && next.key === timers.askingKey()) {
        return
      }

      if (next !== null && isShowing(next)) {
        timers.keepOpen()

        return
      }

      timers.stopAsking()
      closeSoon()

      if (next !== null) {
        startAsking(next)
      }
    },
    handleLeave: () => {
      timers.stopAsking()
      closeSoon()
    },
    handleClose: () => {
      timers.stopAsking()
      timers.keepOpen()
      setIsOpen(false)
    },
  }
}

export type { ShownHover }
