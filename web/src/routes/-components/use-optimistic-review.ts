import { useState } from 'react'

import { newId } from '@/lib/new-id'
import type { Comment } from '@/lib/review-schema'

interface Writing {
  key: string
  comment: Comment
  earlier: string[]
  id: string | null
  isSettled: boolean
}

interface Settling {
  key: string
  id: string
  resolved: boolean
}

const isSameWriting = (one: Comment, other: Comment) =>
  one.author === other.author &&
  one.parent === other.parent &&
  one.path === other.path &&
  one.side === other.side &&
  one.start === other.start &&
  one.end === other.end &&
  one.body.trim() === other.body.trim()

const findServerCopy = (comments: Comment[], writing: Writing, claimed: Map<string, string>) =>
  comments.find((comment) => writing.id !== null && comment.id === writing.id) ??
  comments.find(
    (comment) =>
      !claimed.has(comment.id) &&
      !writing.earlier.includes(comment.id) &&
      isSameWriting(comment, writing.comment),
  )

const claimKeys = (comments: Comment[], writings: Writing[]) => {
  const claimed = new Map<string, string>()

  for (const writing of writings) {
    const copy = findServerCopy(comments, writing, claimed)

    if (copy !== undefined) {
      claimed.set(copy.id, writing.key)
    }
  }

  return claimed
}

const withSettled = (comments: Comment[], { id, resolved }: Settling) =>
  comments.map((comment) => (comment.id === id ? { ...comment, resolved } : comment))

const withPending = (comments: Comment[], writings: Writing[], settlings: Settling[]) => {
  const claimed = claimKeys(comments, writings)
  const keys = new Set(claimed.values())

  const copies = comments.map((comment) => {
    const key = claimed.get(comment.id)

    return key === undefined ? comment : { ...comment, key }
  })

  const waiting = writings
    .filter((writing) => !writing.isSettled && !keys.has(writing.key))
    .map((writing) => writing.comment)

  return settlings.reduce(
    (shown, settling) => withSettled(shown, settling),
    [...copies, ...waiting],
  )
}

const temporaryKey = () => `pending:${newId()}`

const written = (comment: Omit<Comment, 'id' | 'at' | 'author'>, comments: Comment[]): Writing => {
  const key = temporaryKey()
  const shown: Comment = { ...comment, id: key, key, author: 'you', at: new Date().toISOString() }

  return {
    key,
    comment: shown,
    earlier: comments.filter((one) => isSameWriting(one, shown)).map((one) => one.id),
    id: null,
    isSettled: false,
  }
}

const describeFailure = (error: unknown) => (error instanceof Error ? error.message : String(error))

const useOptimisticReview = (refresh: () => Promise<void>) => {
  const [writings, setWritings] = useState<Writing[]>([])
  const [settlings, setSettlings] = useState<Settling[]>([])
  const [failure, setFailure] = useState<string | null>(null)

  const update = (key: string, change: Partial<Writing>) => {
    setWritings((all) => all.map((one) => (one.key === key ? { ...one, ...change } : one)))
  }

  const write = async (writing: Writing, call: () => Promise<string | null>, failed: string) => {
    setFailure(null)
    setWritings((all) => [...all, writing])

    try {
      update(writing.key, { id: await call() })
      await refresh()
      update(writing.key, { isSettled: true })
    } catch (error) {
      setWritings((all) => all.filter((one) => one.key !== writing.key))
      setFailure(`${failed}: ${describeFailure(error)}`)
    }
  }

  const settle = async (
    { id, resolved }: Omit<Settling, 'key'>,
    call: () => Promise<unknown>,
    failed: string,
  ) => {
    const settling = { key: temporaryKey(), id, resolved }

    setFailure(null)
    setSettlings((all) => [...all, settling])

    try {
      await call()
      await refresh()
    } catch (error) {
      setFailure(`${failed}: ${describeFailure(error)}`)
    } finally {
      setSettlings((all) => all.filter((one) => one.key !== settling.key))
    }
  }

  return {
    failure,
    write,
    settle,
    shown: (comments: Comment[]) => withPending(comments, writings, settlings),
    dismiss: () => {
      setFailure(null)
    },
  }
}

export { useOptimisticReview, written }
