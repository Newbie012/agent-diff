import * as v from 'valibot'

import type { LayerPartly, RenderedReviewFile, RenderedRow } from './view-types.ts'

/** A partly read file in `layers show`: its blocks read and in all, and the lines read ones hold. */
const partlySchema = v.object({
  path: v.string(),
  read: v.number(),
  total: v.number(),
  lines: v.object({ new: v.array(v.number()), old: v.array(v.number()) }),
})

const isReadRow = (row: RenderedRow, lines: LayerPartly['lines']) =>
  (row.op === 'add' && row.new !== null && lines.new.includes(row.new)) ||
  (row.op === 'del' && row.old !== null && lines.old.includes(row.old))

const drawn = new WeakMap<RenderedReviewFile, { partly: LayerPartly; file: RenderedReviewFile }>()

/**
 * A partly read file of a stacked layer, its blocks already read marked `read`, as `layers show`
 * names their lines, so they draw faint and the new ones stand out.
 */
const withReadBlocks = (file: RenderedReviewFile, partly: LayerPartly | undefined) => {
  if (partly === undefined || file.rows.length === 0) {
    return file
  }

  const kept = drawn.get(file)

  if (kept?.partly === partly) {
    return kept.file
  }

  const marked = {
    ...file,
    rows: file.rows.map((row) => (isReadRow(row, partly.lines) ? { ...row, read: true } : row)),
  }

  drawn.set(file, { partly, file: marked })

  return marked
}

export { partlySchema, withReadBlocks }
