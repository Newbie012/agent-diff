import { useState } from 'react'
import type { RefObject } from 'react'

import { useOnShown } from '@/hooks/use-on-shown'
import { fileKey, getLayerAt } from '@/lib/review-tree'
import type { RenderedRow, ReviewThread } from '@/lib/view-types'

import type { ReviewState } from './review-state'
import type { useReviewActs } from './use-review-acts'
import type { ReviewPaneProps } from './use-review-model'

/**
 * The layer a thread is read in: the rail's open one when adiff reads the thread there, else the
 * first adiff names (`layers`, from 1).
 */
const getThreadLayer = (state: ReviewPaneProps['state'], thread: ReviewThread) => {
  const open = getLayerAt(state.cursor)

  if (open !== null && thread.layers.includes(open + 1)) {
    return open
  }

  const [first] = thread.layers

  return first === undefined ? null : first - 1
}

/**
 * Picking a thread in the review panel takes the diff to it: its file opens, in the layers rail in
 * the layer adiff reads it in, and once the file's rows are drawn the diff cursor stands on its line.
 */
const NEAR = 'near:'

/** A jump to where a comment was written, for one the branch moved past: its file and line. */
const nearOf = (key: string) => {
  if (!key.startsWith(NEAR)) {
    return null
  }

  const rest = key.slice(NEAR.length)
  const at = rest.lastIndexOf(':')

  return { path: rest.slice(0, at), line: Number(rest.slice(at + 1)) }
}

/**
 * The row a jump lands on: a thread's own row, or, for `near:<path>:<line>`, the first row of that
 * file at or past the line, where a comment the branch moved past was written.
 */
const rowFinder =
  (file: { path: string; rows: RenderedRow[] }, rowOfThread: ReadonlyMap<string, number>) =>
  (key: string): number | undefined => {
    const near = nearOf(key)

    if (near === null) {
      return rowOfThread.get(key)
    }

    if (near.path !== file.path) {
      return undefined
    }

    const at = file.rows.findIndex((row) => row.new !== null && row.new >= near.line)

    return at === -1 ? file.rows.findLastIndex((row) => row.new !== null) : at
  }

const useThreadJump = ({
  props,
  rowOf,
  paneRef,
}: {
  props: ReviewPaneProps
  rowOf: (key: string) => number | undefined
  paneRef: RefObject<HTMLElement | null>
}) => {
  const { state, setState } = props
  const [pending, setPending] = useState<string | null>(null)
  const row = pending === null ? undefined : rowOf(pending)

  useOnShown(row === undefined ? '' : `${pending ?? ''}@${String(row)}`, () => {
    if (row === undefined) {
      return
    }

    setPending(null)
    setState({ ...state, row, anchor: null, focus: 'diff' })

    requestAnimationFrame(() => {
      paneRef.current
        ?.querySelector(`[data-review-diff] [data-review-row="${String(row)}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  })

  return {
    handleJump: (thread: ReviewThread, also: Partial<ReviewState> = {}) => {
      const layer = state.isLayered ? getThreadLayer(state, thread) : null

      setPending(thread.id)

      setState({
        ...state,
        ...also,
        selected: thread.file,
        cursor: layer === null ? `file:${thread.file}` : fileKey(layer, thread.file),
        anchor: null,
      })
    },
    /**
     * A comment the branch moved past opens where it was written: its file, in the layer adiff
     * reads it in when the branch has one, with the cursor at the line it was on or the next one.
     */
    handleShowLayer: (thread: ReviewThread, also: Partial<ReviewState> = {}) => {
      if (thread.file === '') {
        return
      }

      const [first] = thread.layers

      setPending(`${NEAR}${thread.file}:${String(thread.start)}`)

      setState({
        ...state,
        ...also,
        isLayered: first !== undefined,
        selected: thread.file,
        cursor: first === undefined ? `file:${thread.file}` : fileKey(first - 1, thread.file),
        row: 0,
        anchor: null,
      })
    },
  }
}

/** Marks a thread's answers read once the diff shows the thread, never the file's others. */
const useReadOnShown = ({
  threads,
  shown,
  acts,
}: {
  threads: ReviewThread[]
  shown: readonly string[]
  acts: ReturnType<typeof useReviewActs>
}) => {
  const unread = threads.filter(
    (thread) => shown.includes(thread.id) && thread.unread > 0 && thread.state !== 'removed',
  )

  useOnShown(unread.map((thread) => thread.id).join('|'), () => {
    unread.forEach((thread) => {
      void acts.read(thread)
    })
  })
}

export { rowFinder, useReadOnShown, useThreadJump }
