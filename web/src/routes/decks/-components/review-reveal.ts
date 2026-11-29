import { fileKey, getLayerAt, layerKey, ticketKey } from '@/lib/review-tree'

import { getAncestors } from './review-state'
import type { ReviewState } from './review-state'

const withoutKey = (open: Readonly<Record<string, boolean>>, key: string) =>
  Object.fromEntries(Object.entries(open).filter(([candidate]) => candidate !== key))

/** The layer the file is open in: the cursor's when it is on the file, else the first that has it. */
const getFileLayer = (state: ReviewState, layers: readonly { files: readonly string[] }[]) => {
  const at = getLayerAt(state.cursor)

  return at !== null && state.cursor === fileKey(at, state.selected)
    ? at
    : Math.max(
        0,
        layers.findIndex((layer) => layer.files.includes(state.selected)),
      )
}

/**
 * The file on screen always shows in the sidebar, whichever way it was opened (a click, `]`, the
 * panel, search, a type's definition): in the file tree its folders open, in the layers rail its
 * layer opens, and the read layers' row with it when that layer is read. Only a change of file
 * reveals it, so the reader can still close the folder or layer it sits in afterwards.
 */
const revealSelected = (
  previous: ReviewState,
  next: ReviewState,
  layers: readonly { files: readonly string[]; ticket: number | null }[],
): ReviewState => {
  if (next.selected === previous.selected && next.isLayered === previous.isLayered) {
    return next
  }

  if (!next.isLayered) {
    const ancestors = new Set(getAncestors(next.selected))

    return { ...next, collapsed: new Set([...next.collapsed].filter((dir) => !ancestors.has(dir))) }
  }

  const layer = getFileLayer(next, layers)
  const ticket = layers[layer]?.ticket ?? null
  const shut = withoutKey(next.layerOpen, layerKey(layer))

  /* A layer with the cursor on one of its files is open unless closed by hand since, and so is
     the ticket it sits under. */
  return {
    ...next,
    cursor: fileKey(layer, next.selected),
    layerOpen: ticket === null ? shut : withoutKey(shut, ticketKey(ticket)),
  }
}

export { revealSelected }
