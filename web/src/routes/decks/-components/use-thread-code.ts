import { useState } from 'react'

import { useLatest } from '@/hooks/use-latest'
import { useOnShown } from '@/hooks/use-on-shown'
import { loadThreadCode } from '@/lib/review.functions'
import { toAsk } from '@/lib/thread-code'
import type { ThreadCode } from '@/lib/thread-code'
import type { ReviewThread } from '@/lib/view-types'

import type { ReviewPaneProps } from './use-review-model'

interface Found {
  key: string
  found: Readonly<Record<string, ThreadCode>>
}

const NOTHING: Found = { key: '', found: {} }

/**
 * Each card's code, read once for the pile and again only when the branch or a pile file changes:
 * an answer the agent writes in code moves the file, and its card shows the new change.
 */
const useThreadCode = (
  props: ReviewPaneProps,
  { threads, isOn }: { threads: ReviewThread[]; isOn: boolean },
) => {
  const [code, setCode] = useState<Found>(NOTHING)
  const prints = new Map(props.block.files.map((file) => [file.path, file.fingerprint]))

  const key =
    isOn && threads.length > 0
      ? [
          props.block.head.sha,
          ...threads.map((thread) => `${thread.id}@${prints.get(thread.file) ?? ''}`),
        ].join('|')
      : ''

  const latestKey = useLatest(key)

  useOnShown(key, () => {
    const { deck, view, block } = props
    const asks = threads.map((thread) => toAsk(thread))

    const load = async () => {
      try {
        const found = await loadThreadCode({
          data: { deck, point: view.id, branch: block.branch, threads: asks },
        })

        if (latestKey.current === key) {
          setCode({ key, found })
        }
      } catch {
        // A card without its code still reads; the next change asks again.
      }
    }

    void load()
  })

  return code.found
}

export { useThreadCode }
