import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { trimShown } from '@/lib/review-context'
import { placeThreads, splitSettled } from '@/lib/threads'

import type { useReviewComments } from './use-review-comments'
import type { ReviewPaneProps, useReviewModel } from './use-review-model'
import { rowFinder } from './use-shown-threads'

const getShownFile = ({
  props,
  model,
  comments,
  isAllShown,
}: {
  props: ReviewPaneProps
  model: ReturnType<typeof useReviewModel>
  comments: ReturnType<typeof useReviewComments>
  isAllShown: boolean
}) => {
  const found = model.files.get(props.state.selected)

  if (found === undefined || !props.isFileLoaded(found.path)) {
    return {
      file: found,
      selection: null,
      threadRows: [],
      settledRows: [],
      shownThreads: [],
      rowOf: (): number | undefined => undefined,
    }
  }

  const { state, block } = props

  const rows = trimShown(found, {
    context: state.context,
    opened: state.opened[found.path] ?? [],
    runs: state.runs[found.path] ?? [],
    isAllShown,
    layers: block.layers,
    cursor: state.isLayered ? state.cursor : null,
  })

  const file = { ...found, rows }

  const placed = splitSettled(
    placeThreads(file.rows, {
      comments: comments.live.comments,
      path: file.path,
      revision: comments.revision,
    }).byRow,
  )

  return {
    file,
    selection: comments.forFile(`${String(props.blockIndex)}:${file.path}`, {
      path: file.path,
      rows: file.rows,
      isNewOnly: file.isSince === true,
    }),
    threadRows: [...placed.open.keys()],
    settledRows: [...placed.settled.keys()],
    shownThreads: [...placed.open.values()].flat().map((placedThread) => placedThread.root.id),
    rowOf: rowFinder(
      file,
      new Map(
        [...placed.open.entries()].flatMap(([row, threads]) =>
          threads.map((placedThread) => [placedThread.root.id, row] as const),
        ),
      ),
    ),
  }
}

/** The selected file as the diff shows it, with every other layer's lines in place when asked. */
const useShownFile = (input: Omit<Parameters<typeof getShownFile>[0], 'isAllShown'>) => {
  const { isOthersShown } = useReviewPrefs()

  return getShownFile({ ...input, isAllShown: isOthersShown })
}

export { useShownFile }
