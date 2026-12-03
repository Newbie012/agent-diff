import type { MouseEvent } from 'react'

import { useTypeHover } from '@/hooks/use-type-hover'
import { findCodePoint } from '@/lib/code-point'
import { isTypedPath } from '@/lib/type-hover'
import { loadTypeHover } from '@/lib/type-hover.functions'
import type { RenderedReviewFile } from '@/lib/view-types'

interface CodeHoverInput {
  place: string
  branch: string
  file: RenderedReviewFile | undefined
}

const findCode = (event: MouseEvent, file: RenderedReviewFile) => {
  const code = event.target instanceof Element ? event.target.closest('[data-code]') : null
  const at = code?.closest<HTMLElement>('[data-review-row]')?.dataset['reviewRow']
  const row = at === undefined ? undefined : file.rows[Number(at)]

  if (code === null || row === undefined || row.op === 'del') {
    return null
  }

  return row.new === null ? null : { code, line: row.new }
}

const useCodeHover = ({ place, branch, file }: CodeHoverInput) => {
  const hover = useTypeHover((at, signal) =>
    loadTypeHover({
      data: {
        place,
        branch,
        path: file?.path ?? '',
        line: at.line,
        column: at.column,
        blob: file?.blob ?? '',
      },
      signal,
    }),
  )

  const isTyped = file !== undefined && file.newSha !== null && isTypedPath(file.path)

  return {
    hover,
    handleMove: (event: MouseEvent) => {
      if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) {
        return
      }

      const found = isTyped && event.buttons === 0 ? findCode(event, file) : null

      hover.point(
        found === null ? null : findCodePoint(found.code, { line: found.line, pointer: event }),
      )
    },
  }
}

export { useCodeHover }
