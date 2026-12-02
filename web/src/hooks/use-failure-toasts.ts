import { useEffect, useRef } from 'react'

import { useToast } from '@/components/ui/toast'

import { useIsPhone } from './use-is-phone'

interface Failing {
  failure: string | null
  handleDismissFailure: () => void
}

/**
 * On a phone, says each failure in a toast that stays until it is dismissed, so it reads on any
 * screen: a phone shows one screen at a time, and the diff, where a wide screen says it, may not be
 * the one shown.
 */
const usePhoneFailures = (from: Failing[]) => {
  const toast = useToast()
  const isOn = useIsPhone()
  const shown = useRef(new Map<number, { failure: string; id: string }>())
  const latest = useRef(from)

  const sayOne = (at: number, failure: string) => {
    const dismiss = () => {
      if (shown.current.get(at)?.failure === failure) {
        shown.current.delete(at)
        latest.current[at]?.handleDismissFailure()
      }
    }

    const id: string = toast.add({
      title: failure,
      type: 'error',
      priority: 'high',
      timeout: 0,
      actionProps: {
        children: 'Dismiss',
        onClick: () => {
          toast.close(id)
        },
      },
      onClose: dismiss,
    })

    shown.current.set(at, { failure, id })
  }

  // Runs after every render: it only acts when a failure came or went.
  useEffect(() => {
    latest.current = from

    from.forEach((one, at) => {
      const was = shown.current.get(at)
      const failure = isOn ? one.failure : null

      if (was !== undefined && was.failure !== failure) {
        shown.current.delete(at)
        toast.close(was.id)
      }

      if (failure !== null && was?.failure !== failure) {
        sayOne(at, failure)
      }
    })
  })
}

export { usePhoneFailures }
