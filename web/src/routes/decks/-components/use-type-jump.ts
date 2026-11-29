import { useState } from 'react'
import type { RefObject } from 'react'

import { useOnShown } from '@/hooks/use-on-shown'
import type { RenderedReviewFile } from '@/lib/view-types'

import type { ReviewPaneProps } from './use-review-model'

interface JumpTarget {
  path: string
  line: number
  row: number | null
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

const getKey = (target: JumpTarget | null, input: TypeJumpInput) => {
  if (target === null || input.shown?.path !== target.path) {
    return ''
  }

  if (!input.props.isFileLoaded(target.path)) {
    return ''
  }

  const at = `${target.path}:${String(target.line)}`

  return target.row === null ? `open:${at}` : `scroll:${at}:${String(target.row)}`
}

const openAt = ({ props, shown, whole }: TypeJumpInput, line: number) => {
  const shownRow = findRow(shown, line)
  const wholeRow = findRow(whole, line)
  const row = shownRow === -1 ? Math.max(0, wholeRow) : shownRow
  const context = shownRow === -1 && wholeRow !== -1 ? 'whole' : props.state.context

  props.setState({ ...props.state, context, focus: 'diff', row, anchor: null })

  return row
}

const scrollTo = (paneRef: RefObject<HTMLElement | null>, row: number) => {
  paneRef.current
    ?.querySelector(`[data-review-row="${String(row)}"]`)
    ?.scrollIntoView({ block: 'center' })

  paneRef.current?.focus({ preventScroll: true })
}

const useTypeJump = (input: TypeJumpInput) => {
  const [target, setTarget] = useState<JumpTarget | null>(null)
  const { props, paneRef } = input
  const paths = new Set(props.block.files.map((file) => file.path))

  useOnShown(getKey(target, input), () => {
    if (target?.row === null) {
      setTarget({ ...target, row: openAt(input, target.line) })
    } else if (target !== null) {
      scrollTo(paneRef, target.row)
      setTarget(null)
    }
  })

  return {
    canJump: (path: string) => paths.has(path),
    handleJump: (path: string, line: number) => {
      input.onOpen(path)
      setTarget({ path, line, row: null })
    },
  }
}

export { useTypeJump }
