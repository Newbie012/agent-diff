import { useState } from 'react'
import type { RefObject } from 'react'

import { useOnShown } from '@/hooks/use-on-shown'
import type { RenderedReviewFile } from '@/lib/view-types'

import { widenedTo } from './use-fold-open'
import type { ReviewPaneProps } from './use-review-model'

interface JumpTarget {
  path: string
  line: number
  row: number | null
  /** Whether the diff already widened to the whole file to find the line. */
  isWidened: boolean
}

interface TypeJumpInput {
  props: ReviewPaneProps
  shown: RenderedReviewFile | undefined
  whole: RenderedReviewFile | undefined
  paneRef: RefObject<HTMLElement | null>
  onOpen: (path: string) => void
}

const findRow = (file: RenderedReviewFile | undefined, line: number) =>
  file?.rows.findIndex((row) => row.new === line) ?? -1

/** The step a target on the open file is at: opened, found after widening, or scrolled to. */
const getStepKey = (target: JumpTarget, shown: RenderedReviewFile | undefined) => {
  const at = `${target.path}:${String(target.line)}`

  if (target.row !== null) {
    return `scroll:${at}:${String(target.row)}`
  }

  if (!target.isWidened) {
    return `open:${at}`
  }

  const row = findRow(shown, target.line)

  return row === -1 ? '' : `found:${at}:${String(row)}`
}

/** The key changes once per step, and is empty until the target's file is drawn. */
const getKey = (target: JumpTarget | null, input: TypeJumpInput) => {
  if (target === null || input.shown?.path !== target.path) {
    return ''
  }

  return input.props.isFileLoaded(target.path) ? getStepKey(target, input.shown) : ''
}

/**
 * Puts the diff cursor on the line once it shows. A line folded away widens the diff to the whole
 * file first, which also opens it when another layer's lines hide it; the next draw finds it.
 */
const openAt = ({ props, shown, whole }: TypeJumpInput, target: JumpTarget): JumpTarget => {
  const shownRow = findRow(shown, target.line)

  const isHidden = shownRow === -1 && !target.isWidened && findRow(whole, target.line) !== -1

  if (isHidden && whole !== undefined) {
    props.setState(
      widenedTo(props.state, { path: target.path, line: target.line, rows: whole.rows }),
    )

    return { ...target, isWidened: true }
  }

  const row = Math.max(0, shownRow)

  props.setState({ ...props.state, focus: 'diff', row, anchor: null })

  return { ...target, row }
}

/** A row is centred with as much room above it as below. */
const HALVES = 2

/**
 * Centres the row in the diff. The diff is scrolled by hand: WebKit drops a `scrollIntoView` asked
 * before it lays out a diff that has just opened, as one opened from search on a phone.
 */
const scrollTo = (paneRef: RefObject<HTMLElement | null>, row: number) => {
  const found = paneRef.current?.querySelector(`[data-review-row="${String(row)}"]`)
  const diff = found?.closest<HTMLElement>('[data-review-diff]')

  if (found !== undefined && found !== null && diff !== null && diff !== undefined) {
    const box = diff.getBoundingClientRect()
    const at = found.getBoundingClientRect()

    diff.scrollTop += Math.round(at.top - box.top - (box.height - at.height) / HALVES)
  }

  paneRef.current?.focus({ preventScroll: true })
}

const useTypeJump = (input: TypeJumpInput) => {
  const [target, setTarget] = useState<JumpTarget | null>(null)
  const { props, paneRef } = input
  const paths = new Set(props.block.files.map((file) => file.path))

  useOnShown(getKey(target, input), () => {
    if (target?.row === null) {
      setTarget(openAt(input, target))
    } else if (target !== null) {
      scrollTo(paneRef, target.row)
      setTarget(null)
    }
  })

  return {
    canJump: (path: string) => paths.has(path),
    handleJump: (path: string, line: number) => {
      input.onOpen(path)
      setTarget({ path, line, row: null, isWidened: false })
    },
  }
}

export { useTypeJump }
