import { useCallback, useRef, useState } from 'react'

import { useOnShown } from '@/hooks/use-on-shown'
import type { RenderedReviewFile, RenderedRow } from '@/lib/view-types'

import { ScopeStack } from './review-scope'
import { placeRow } from './scope-place'
import { widenedTo } from './use-fold-open'
import { useKeptTopRow } from './use-kept-top-row'
import type { ReviewPaneProps } from './use-review-model'
import { useScopeLines } from './use-scope-lines'

interface ScopeInput {
  props: ReviewPaneProps
  file: RenderedReviewFile | undefined
  whole: RenderedReviewFile | undefined
}

const useScopeJump = ({
  props,
  file,
  whole,
  container,
}: ScopeInput & { container: HTMLElement | null }) => {
  const { state, setState } = props
  const [wanted, setWanted] = useState<number | null>(null)
  const rows = file?.rows ?? []
  const wantedRow = wanted === null ? -1 : rows.findIndex((row) => row.new === wanted)
  const shape = `${file?.fingerprint ?? ''}|${String(state.context)}|${String(state.isWrapped)}`

  useOnShown(wantedRow === -1 ? '' : `${String(wanted)}|${shape}`, () => {
    if (container !== null && file !== undefined) {
      placeRow(container, file, wantedRow)
    }

    setWanted(null)
  })

  return (line: number) => {
    setWanted(line)

    if (!rows.some((row) => row.new === line)) {
      setState(widenedTo(state, { path: state.selected, line, rows: whole?.rows ?? [] }))
    }
  }
}

const usePan = () => {
  const pan = useRef<{ node: HTMLDivElement | null; left: number }>({ node: null, left: 0 })

  const panRef = useCallback((node: HTMLDivElement | null) => {
    pan.current.node = node

    if (node !== null) {
      node.scrollLeft = pan.current.left
    }
  }, [])

  return {
    panRef,
    handleCodeScroll: (left: number) => {
      pan.current.left = left

      if (pan.current.node !== null) {
        pan.current.node.scrollLeft = left
      }
    },
  }
}

/** Built once per file's rows: a long file has thousands, and the stack rerenders as it scrolls. */
const byRows = <Value,>(read: (row: RenderedRow) => Value) => {
  const made = new WeakMap<RenderedRow[], Map<number, Value>>()

  return (file: RenderedReviewFile | undefined) => {
    const rows = file?.rows ?? []
    const found = made.get(rows)

    if (found !== undefined) {
      return found
    }

    const lines = new Map(
      rows.flatMap((row) => (row.new === null ? [] : [[row.new, read(row)] as const])),
    )

    made.set(rows, lines)

    return lines
  }
}

const getTexts = byRows((row) => row.html)

const getOps = byRows((row) => row.op)

const getOlds = byRows((row) => row.old)

const useScope = ({ props, file, whole }: ScopeInput) => {
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [grid, setGrid] = useState<HTMLElement | null>(null)
  const lines = useScopeLines(container, { grid, file })

  useKeptTopRow(container, { grid, file, isWrapped: props.state.isWrapped })
  const handlePick = useScopeJump({ props, file, whole, container })
  const { panRef, handleCodeScroll } = usePan()
  const texts = getTexts(whole)
  const ops = getOps(file)
  const olds = getOlds(whole)

  return {
    setContainer,
    setGrid,
    handleCodeScroll,
    stack: (
      <ScopeStack
        htmlOf={(line) => texts.get(line) ?? ''}
        lines={lines}
        oldOf={(line) => olds.get(line) ?? null}
        onPick={handlePick}
        opOf={(line) => ops.get(line) ?? 'ctx'}
        panRef={panRef}
      />
    ),
  }
}

export { useScope }
