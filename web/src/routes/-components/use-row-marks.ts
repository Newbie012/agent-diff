import { useCallback } from 'react'

import { useLatest } from '@/hooks/use-latest'
import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { getEditorLinks, getFolderLink } from '@/lib/editor-link'
import {
  getLayerDrafts,
  getLayerLineMarks,
  getLayerThreads,
  getStackedLayer,
} from '@/lib/layer-threads'
import { getLayerAt } from '@/lib/review-tree'
import { getRowMarks } from '@/lib/thread-stand'
import type { RenderedReviewFile, RenderedRow } from '@/lib/view-types'

import type { SettledAside } from './settled-list'
import type { ReviewPaneProps } from './use-review-model'

// Links for every row of a file, built once per rows, worktree and editor.
const linksOf = new WeakMap<RenderedRow[], Map<string, (string | null)[]>>()

const getLinks = (input: Parameters<typeof getEditorLinks>[0]) => {
  if (input.file === undefined) {
    return []
  }

  const known = linksOf.get(input.file.rows) ?? new Map<string, (string | null)[]>()
  const key = `${input.worktree ?? ''}|${input.file.path}|${input.file.status}|${input.editor}`
  const found = known.get(key) ?? getEditorLinks(input)

  known.set(key, found)
  linksOf.set(input.file.rows, known)

  return found
}

/**
 * The lines the diff on screen adds and removes, as adiff counts them: the change since review in
 * that view, the open layer's part in the layers rail, else the whole file.
 */
const getShownCounts = (props: ReviewPaneProps, file: RenderedReviewFile) => {
  const index = props.state.isLayered ? getLayerAt(props.state.cursor) : null
  const parts = index === null ? [] : (props.block.layers[index]?.parts ?? [])
  const part = parts.find((one) => one.path === file.path)
  const counted = part === undefined || file.isSince === true ? file : part

  return { added: counted.added, removed: counted.removed }
}

/** The row whose settled threads are open, read from `path#row` while that file is shown. */
const getOpenRow = (settledAt: string | null, path: string) => {
  const [at, row] = settledAt?.split('#') ?? []

  return at === path && row !== undefined ? Number(row) : null
}

/** The file's settled threads, which take no row: opening a line's puts the cursor on it. */
const useSettledAside = (
  props: ReviewPaneProps,
  file: RenderedReviewFile | undefined,
  count: number,
): SettledAside => {
  const latest = useLatest(props)
  const path = file?.path ?? ''

  const onOpen = useCallback(
    (row: number | null) => {
      const { state, setState } = latest.current

      setState(
        row === null
          ? { ...state, settledAt: null }
          : { ...state, settledAt: `${path}#${String(row)}`, focus: 'diff', row, anchor: null },
      )
    },
    [latest, path],
  )

  return { count, openRow: getOpenRow(props.state.settledAt, path), onOpen }
}

const useRowMarks = (props: ReviewPaneProps, file: RenderedReviewFile | undefined) => {
  const { editor } = useReviewPrefs()
  const mark = props.block.fileMarks.find((one) => one.path === file?.path)
  const settled = useSettledAside(props, file, mark?.settled ?? 0)
  const stacked = getStackedLayer(props.block, props.state)
  const threads = getLayerThreads(props.block.threads, stacked)

  return {
    counts: file === undefined ? { added: 0, removed: 0 } : getShownCounts(props, file),
    editorLinks: getLinks({ worktree: props.block.worktree, file, editor }),
    editorFolder: getFolderLink(props.block.worktree, editor),
    settled,
    lineMarks: getRowMarks({
      lineMarks: stacked === undefined ? props.block.lineMarks : getLayerLineMarks(threads),
      threads,
      drafts: getLayerDrafts(props.extras.drafts, stacked),
      path: file?.path ?? '',
      rows: file?.rows ?? [],
      layer: props.state.isLayered ? getLayerAt(props.state.cursor) : null,
    }),
  }
}

export { useRowMarks }
