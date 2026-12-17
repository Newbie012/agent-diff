import { useState } from 'react'

import { useWindowEvent } from '@/hooks/use-window-event'
import { getPicked, isRowAt } from '@/lib/threads'
import type { PickedRows } from '@/lib/threads'
import type { RenderedRow } from '@/lib/view-types'

interface Selection {
  key: string
  from: number
  to: number
  /** The lines picked, so the pick survives rows that move while the reviewer writes. */
  lines: PickedRows | null
  isDragging: boolean
  isComposing: boolean
}

/**
 * Where the picked lines are now. An agent may change the file while the reviewer writes, which
 * shifts the rows; the pick follows its lines rather than staying on row numbers.
 */
const locate = (rows: readonly RenderedRow[], selection: Selection) => {
  const { lines } = selection

  if (lines === null) {
    return [selection.from, selection.to] as const
  }

  const first = rows.findIndex((row) => isRowAt(row, lines.from))
  const last = rows.findIndex((row) => isRowAt(row, lines.to))

  return first === -1 || last === -1
    ? ([selection.from, selection.to] as const)
    : ([first, last] as const)
}

const useLineSelection = () => {
  const [selection, setSelection] = useState<Selection | null>(null)

  useWindowEvent('mouseup', () => {
    if (selection?.isDragging === true) {
      setSelection({ ...selection, isDragging: false })
    }
  })

  /** `isNewOnly`: only rows with a new line take a comment, as in a diff since review. */
  const forFile = (key: string, rows: readonly RenderedRow[] = [], isNewOnly = false) => {
    const current = selection?.key === key ? selection : null
    const at = current === null ? null : locate(rows, current)

    const pick = (
      from: number,
      to: number,
      flags: Pick<Selection, 'isDragging' | 'isComposing'>,
    ) => {
      if (isNewOnly && rows[from]?.new === null) {
        return
      }

      setSelection({ key, from, to, lines: getPicked(rows, [from, to], isNewOnly), ...flags })
    }

    return {
      selected: at,
      lines: current?.lines ?? null,
      composerAt:
        current && at && !current.isDragging && current.isComposing ? Math.max(...at) : null,
      handleStart: (row: number) => {
        pick(row, row, { isDragging: true, isComposing: true })
      },
      handleMove: (row: number) => {
        if (current?.isDragging === true && at !== null) {
          pick(at[0], row, { isDragging: true, isComposing: true })
        }
      },
      handleCancel: () => {
        setSelection(null)
      },
      /** Opens the box on these lines again, unless the reviewer has picked other lines since. */
      handleReopen: () => {
        setSelection((now) => now ?? current)
      },
      handleMark: (from: number, to: number) => {
        pick(from, to, { isDragging: false, isComposing: false })
      },
      handleCompose: (from: number, to: number) => {
        pick(from, to, { isDragging: false, isComposing: true })
      },
    }
  }

  return {
    forFile,
    clear: () => {
      setSelection(null)
    },
  }
}

export { useLineSelection }
