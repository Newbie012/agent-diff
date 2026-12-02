import { useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'

import type { PanelDraft, PanelRemark } from '@/lib/review-panel'
import { getOrderKey } from '@/lib/review-tree'
import {
  actOnRemarkFn,
  actOnReview,
  editReviewDraft,
  settleReviewComment,
} from '@/lib/review.functions'
import type { ReviewThread } from '@/lib/view-types'

interface Target {
  place: string
  branch: string
}

interface Shown {
  threads: ReviewThread[]
  remarks: PanelRemark[]
  drafts: PanelDraft[]
}

type Change = (shown: Shown) => Shown

interface Pending {
  key: number
  change: Change
}

const describeFailure = (error: unknown) => (error instanceof Error ? error.message : String(error))

const onThread =
  (id: string, edit: (thread: ReviewThread) => ReviewThread): Change =>
  (shown) => ({
    ...shown,
    threads: shown.threads.map((thread) => (thread.id === id ? edit(thread) : thread)),
  })

const onRemark =
  (id: string, edit: (remark: PanelRemark) => PanelRemark | null): Change =>
  (shown) => ({
    ...shown,
    remarks: shown.remarks.flatMap((remark) => {
      if (remark.id !== id) {
        return [remark]
      }

      const edited = edit(remark)

      return edited === null ? [] : [edited]
    }),
  })

const onDraft =
  (id: string, body: string | null): Change =>
  (shown) => ({
    ...shown,
    drafts: shown.drafts.flatMap((draft) => {
      if (draft.id !== id) {
        return [draft]
      }

      return body === null ? [] : [{ ...draft, body }]
    }),
  })

/** A thread as it reads once the reviewer settles it, until adiff's answer replaces it. */
const asSettled = (thread: ReviewThread): ReviewThread => ({
  ...thread,
  isSettled: true,
  isSettleable: false,
  stand: 'settled',
  section: 'settled',
})

/** A thread as it reads once the reviewer removes it, until adiff's answer replaces it. */
const asRemoved = (thread: ReviewThread): ReviewThread => ({
  ...thread,
  state: 'removed',
  isSettleable: false,
  stand: 'gone',
  section: 'removed',
})

const SECTION_OF_STAND = { waiting: 'with', filed: 'filed' } as const

/** A settled thread as it reads once reopened: back with the agent, or with you if it answered last. */
const asReopened = (thread: ReviewThread): ReviewThread => {
  const stand = thread.turns.at(-1)?.voice === 'agent' ? 'answered' : 'filed'

  return {
    ...thread,
    isSettled: false,
    stand,
    section: thread.isMovedPast ? 'movedOn' : stand,
  }
}

/**
 * A thread as it reads once the reviewer replies: the reply is the newest turn, nothing unread,
 * and it is open again and back with the agent: picked up if it took the thread before.
 */
const asReplied =
  (body: string) =>
  (thread: ReviewThread): ReviewThread => {
    const stand = thread.isTaken ? 'waiting' : 'filed'

    return {
      ...thread,
      unread: 0,
      isSettled: false,
      isSettleable: false,
      stand,
      section: thread.isMovedPast ? 'movedOn' : SECTION_OF_STAND[stand],
      turns: [...thread.turns, { voice: 'reviewer', body, at: new Date().toISOString() }],
    }
  }

const settledRead: Change = (shown) => ({
  ...shown,
  threads: shown.threads.map((thread) => (thread.isSettleable ? asSettled(thread) : thread)),
})

/**
 * A new order, once asked for, shows as asked at once and stays so until the order it was asked
 * over changes: the agent may take a while to write it.
 */
const actFor =
  (target: Target) =>
  (name: Parameters<typeof actOnReview>[0]['data']['act'], id = '') =>
  () =>
    actOnReview({ data: { ...target, act: name, id } })

const useOrderAsk = () => {
  const [asked, setAsked] = useState<string | null>(null)

  return {
    asked,
    mark: (layers: Parameters<typeof getOrderKey>[0]) => {
      setAsked(getOrderKey(layers))
    },
  }
}

/**
 * Shows a change while work another hook owns is under way: the diff card's settle and reply write
 * and read through their own hook, and the panel's lists follow them here.
 */
const echoesFor = (setPending: Dispatch<SetStateAction<Pending[]>>) => {
  const echo = async (change: Change, work: () => Promise<unknown>) => {
    const key = Date.now() + Math.random()

    setPending((all) => [...all, { key, change }])

    try {
      await work()
    } finally {
      setPending((all) => all.filter((one) => one.key !== key))
    }
  }

  return {
    echoResolve: (id: string, resolved: boolean, work: () => Promise<unknown>) =>
      echo(onThread(id, resolved ? asSettled : asReopened), work),
    echoReply: (id: string, body: string, work: () => Promise<unknown>) =>
      echo(onThread(id, asReplied(body)), work),
  }
}

/** Shows a change while its act is on its way; true once adiff took it and the review was read again. */
const attemptFor =
  ({
    setPending,
    setFailure,
    refresh,
  }: {
    setPending: Dispatch<SetStateAction<Pending[]>>
    setFailure: (failure: string | null) => void
    refresh: () => Promise<void>
  }) =>
  async (change: Change, call: () => Promise<unknown>, failed: string) => {
    const key = Date.now() + Math.random()

    setFailure(null)
    setPending((all) => [...all, { key, change }])

    try {
      await call()
      await refresh()

      return true
    } catch (error) {
      setFailure(`${failed}: ${describeFailure(error)}`)

      return false
    } finally {
      setPending((all) => all.filter((one) => one.key !== key))
    }
  }

const useReviewActs = (target: Target, refresh: () => Promise<void>) => {
  const [pending, setPending] = useState<Pending[]>([])
  const [failure, setFailure] = useState<string | null>(null)
  const order = useOrderAsk()

  const attempt = attemptFor({ setPending, setFailure, refresh })

  const act = actFor(target)

  return {
    failure,
    handleDismissFailure: () => {
      setFailure(null)
    },
    shown: (shown: Shown) => pending.reduce((all, one) => one.change(all), shown),
    ...echoesFor(setPending),
    settle: (thread: ReviewThread) =>
      attempt(
        onThread(thread.id, (one) => (one.isSettled ? asReopened(one) : asSettled(one))),
        () =>
          settleReviewComment({ data: { ...target, id: thread.id, settled: !thread.isSettled } }),
        thread.isSettled ? 'The thread was not taken back' : 'The thread was not settled',
      ),
    remove: (thread: ReviewThread) => {
      const isRemoved = thread.state === 'removed'

      return attempt(
        onThread(thread.id, (one) => (isRemoved ? { ...one, state: 'sent' } : asRemoved(one))),
        act(isRemoved ? 'restore' : 'remove', thread.id),
        isRemoved ? 'The comment was not restored' : 'The comment was not removed',
      )
    },
    read: (thread: ReviewThread) =>
      attempt(
        onThread(thread.id, (one) => ({ ...one, unread: 0 })),
        act('read', thread.id),
        'The answer was not marked read',
      ),
    settleRead: () => attempt(settledRead, act('settleRead'), 'Nothing was settled'),
    layersAsked: order.asked,
    askLayers: async (layers: Parameters<typeof getOrderKey>[0]) => {
      order.mark(layers)
      await attempt((shown) => shown, act('askLayers'), 'The agent was not asked')
    },
    sendDrafts: () =>
      attempt((shown) => ({ ...shown, drafts: [] }), act('sendDrafts'), 'The notes were not sent'),
    remark: (
      remark: PanelRemark,
      name: 'accept' | 'dismiss' | 'restore' | 'reply',
      body?: string,
    ) =>
      attempt(
        onRemark(remark.id, (one) => {
          if (name === 'accept') {
            return null
          }

          return name === 'reply'
            ? one
            : { ...one, state: name === 'dismiss' ? 'dismissed' : 'waiting' }
        }),
        () => actOnRemarkFn({ data: { ...target, id: remark.id, act: name, body: body ?? '' } }),
        `The remark was not ${name === 'reply' ? 'answered' : `${name}ed`}`,
      ),
    draft: (draft: PanelDraft, body: string | null) =>
      attempt(
        onDraft(draft.id, body),
        () => editReviewDraft({ data: { ...target, id: draft.id, body } }),
        body === null ? 'The note was not dropped' : 'The note was not reworded',
      ),
  }
}

export { useReviewActs }
export type { Shown }
