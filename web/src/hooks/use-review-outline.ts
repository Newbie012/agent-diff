import { useCallback, useEffect, useRef, useState } from 'react'

import { useEventSource } from '@/hooks/use-event-source'
import { useSettling } from '@/hooks/use-settling'
import { nameThreadLayers } from '@/lib/adiff-answers'
import { createCoalesced } from '@/lib/coalesce'
import { loadReviewOutline } from '@/lib/decks.functions'
import { tellListener } from '@/lib/listener-feed'
import { createReads, readNewest } from '@/lib/newest-read'
import { loadReviewParts } from '@/lib/review.functions'
import type { LayerFields, ReviewOutline } from '@/lib/view-types'

interface ReviewTarget {
  deck: string
  point: string
  branch: string
  kept: ReviewOutline | null
}

const remembered = new Map<string, ReviewOutline>()

const keyOf = ({ deck, point, branch }: Omit<ReviewTarget, 'kept'>) => `${deck}|${point}|${branch}`

type Part = 'comments' | 'state' | 'layers'

const PARTS: readonly Part[] = ['comments', 'state', 'layers']

/** A re-read: the whole review (the branch moved), or only the answers that changed. */
interface Change {
  isWhole: boolean
  parts: readonly Part[]
}

const toWhat = (data: string): string[] => {
  try {
    const told: unknown = JSON.parse(data)

    return typeof told === 'object' && told !== null && 'what' in told && Array.isArray(told.what)
      ? told.what.map(String)
      : []
  } catch {
    return []
  }
}

const toParts = (what: readonly string[]) => PARTS.filter((part) => what.includes(part))

/**
 * One re-read at a time: changes that come while it runs share the next one, which reads the
 * branch again when any of them asked for that, else every answer any of them named.
 */
const createRereads = () => {
  const held = { isWhole: false, parts: new Set<Part>(), run: async (_change: Change) => {} }

  const once = createCoalesced(async () => {
    const change = { isWhole: held.isWhole, parts: [...held.parts] }

    held.isWhole = false
    held.parts.clear()

    await held.run(change)
  })

  return {
    set: (run: (change: Change) => Promise<void>) => {
      held.run = run
    },
    ask: async ({ isWhole, parts }: Change) => {
      held.isWhole ||= isWhole

      parts.forEach((part) => {
        held.parts.add(part)
      })

      await once()
    },
  }
}

const useNewestReads = (
  { deck, point, branch }: Omit<ReviewTarget, 'kept'>,
  {
    show,
    merge,
  }: { show: (next: ReviewOutline) => void; merge: (fields: Partial<ReviewOutline>) => void },
) => {
  const reads = useRef(createReads())

  const read = useCallback(
    (data: { isFresh: boolean; isWhole: boolean }) =>
      readNewest(reads.current, () =>
        loadReviewOutline({ data: { deck, point, branch, ...data } }),
      ),
    [deck, point, branch],
  )

  const rereads = useRef<ReturnType<typeof createRereads> | null>(null)

  const reread = useCallback(
    async (change: Change) => {
      rereads.current ??= createRereads()

      rereads.current.set(async ({ isWhole, parts }) => {
        if (isWhole) {
          const next = await read({ isFresh: true, isWhole: true })

          if (next !== null) {
            show(next)
          }
        } else if (parts.length > 0) {
          merge(await loadReviewParts({ data: { deck, point, branch, parts: [...parts] } }))
        }
      })

      await rereads.current.ask(change)
    },
    [read, show, merge, deck, point, branch],
  )

  return { read, reread }
}

/** Reads the remembered outline, if any is missing, then a fresh one, when the review opens. */
const useFirstReads = (
  target: Omit<ReviewTarget, 'kept'>,
  {
    read,
    show,
  }: Pick<ReturnType<typeof useNewestReads>, 'read'> & { show: (next: ReviewOutline) => void },
) => {
  const { deck, point, branch } = target

  useEffect(() => {
    const showing = { isCurrent: true }

    const load = async (isFresh: boolean) => {
      const next = await read({ isFresh, isWhole: true })

      if (showing.isCurrent && next !== null) {
        show(next)
      }
    }

    const both = async () => {
      if (remembered.get(keyOf({ deck, point, branch })) === undefined) {
        await load(false)
      }

      await load(true)
    }

    void both()

    return () => {
      showing.isCurrent = false
    }
  }, [deck, point, branch, read, show])
}

/** The outline on screen, remembered per review so a slide that comes back draws at once. */
const useKeptOutline = (key: string, kept: ReviewOutline | null) => {
  const [outline, setOutline] = useState(() => remembered.get(key) ?? kept)

  const show = useCallback(
    (next: ReviewOutline) => {
      remembered.set(key, next)
      setOutline(next)
    },
    [key],
  )

  const merge = useCallback(
    (fields: Partial<ReviewOutline>) => {
      setOutline((was) => {
        const next = was === null ? was : { ...was, ...fields }

        if (next !== null) {
          remembered.set(key, next)
        }

        return next
      })
    },
    [key],
  )

  return { outline, show, merge }
}

interface Words {
  key: string
  reread: (change: Change) => Promise<void>
  settle: (work: Promise<unknown>) => Promise<void>
  onChanged: (what: readonly string[]) => Promise<unknown>
}

const WHOLE: Change = { isWhole: true, parts: [] }

/**
 * What the page does on each word from the review's stream: read again only the answers adiff
 * names, the whole review when the branch moved or the stream was down, and pass the listener on.
 */
const getWords = ({ key, reread, settle, onChanged }: Words) => ({
  changed: (data: string) => {
    const what = toWhat(data)
    const parts = toParts(what)

    // Only a read of the review's answers settles a write: drafts and remarks alone never do.
    if (parts.length === 0) {
      void onChanged(what)

      return
    }

    void settle(Promise.all([reread({ isWhole: false, parts }), onChanged(what)]))
  },
  moved: () => {
    void settle(reread(WHOLE))
  },
  reconnected: () => {
    void settle(Promise.all([reread(WHOLE), onChanged(['other'])]))
  },
  listener: (data: string) => {
    tellListener(key, data)
  },
})

/**
 * The review's outline, kept current from its event stream. `onChanged` reads what else a change
 * touched (adiff's `other`: drafts and remarks). `refresh` waits for the read a write brings.
 */
export const useReviewOutline = (
  target: ReviewTarget,
  onChanged: (what: readonly string[]) => Promise<unknown>,
) => {
  const { deck, point, branch } = target
  const key = keyOf(target)
  const { outline, show, merge } = useKeptOutline(key, target.kept)

  const { read, reread } = useNewestReads({ deck, point, branch }, { show, merge })

  const { settle, awaitNext } = useSettling(() =>
    Promise.all([reread({ isWhole: false, parts: PARTS }), onChanged(['other'])]),
  )

  useFirstReads({ deck, point, branch }, { read, show })

  const query = new URLSearchParams({ point, branch })

  useEventSource(
    `/decks/${encodeURIComponent(deck)}/review-events?${query}`,
    getWords({ key, reread, settle, onChanged }),
  )

  const refresh = useCallback(
    (isWhole = false) => (isWhole ? reread(WHOLE) : awaitNext()),
    [reread, awaitNext],
  )

  return { outline, refresh }
}

/**
 * The layers adiff answered the last mark with, laid over the outline they were answered against
 * until the review is read again, so a layer reads done at once. Each thread names its first layer
 * by that layer's address.
 */
export const useAnsweredLayers = (outline: ReviewOutline) => {
  const [answered, setAnswered] = useState<{ on: ReviewOutline; told: LayerFields } | null>(null)
  const told = answered?.on === outline ? answered.told : outline

  return {
    layers: told.layers,
    tickets: told.tickets,
    threads: nameThreadLayers(outline.threads, told.layers),
    handleLayers: (next: LayerFields | null) => {
      if (next !== null) {
        setAnswered({ on: outline, told: next })
      }
    },
  }
}
