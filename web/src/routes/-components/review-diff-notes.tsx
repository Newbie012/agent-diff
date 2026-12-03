import { getLayerAt } from '@/lib/review-tree'
import { isChangedIn } from '@/lib/since-review'
import type { RenderedReview, RenderedReviewFile, SinceReview } from '@/lib/view-types'

import { LineCounts } from './line-counts'
import { RangeBar } from './range-bar'
import { getShownLayer } from './review-layout'
import type { ReviewState } from './review-state'
import { SinceBar } from './since-bar'

type SinceMode = 'since' | 'full'

interface SinceView {
  modeOf: (path: string) => SinceMode | null
  setMode: (mode: SinceMode) => void
}

/** A file reviewed, then changed: the bar that says so, over either view of it. */
const FileSince = ({
  path,
  view,
  getSince,
  cursor,
}: {
  path: string
  view: SinceView
  getSince: (path: string, layer?: number | null) => SinceReview | undefined
  /** The cursor in the layers rail, else null. */
  cursor: string | null
}) => {
  const layer = cursor === null ? null : getLayerAt(cursor)
  const told = getSince(path, layer)
  // Only the layers whose part changed read the file as changed since review.
  const since = told !== undefined && isChangedIn(told, layer) ? told : undefined

  return since === undefined ? null : (
    <SinceBar
      mode={view.modeOf(path)}
      onMode={(mode) => {
        view.setMode(mode)
      }}
      since={since}
    />
  )
}

/** The stacked layer the rail has open and the file is read in, if any. */
const getRangedLayer = (
  { block, state }: { block: RenderedReview; state: ReviewState },
  path: string,
) => {
  const at = getShownLayer(state, block.layers)
  const layer = at === null ? undefined : block.layers[at]

  return layer?.range === null || layer?.files.includes(path) !== true ? undefined : layer
}

/**
 * Over the file: in a stacked layer, the range its own diff runs between; else the since bar,
 * told the open layer when the rail reads by layers.
 */
const FileOver = ({
  block,
  state,
  file,
  getSince,
  view,
}: {
  block: RenderedReview
  state: ReviewState
  file: RenderedReviewFile
  getSince: (path: string, layer?: number | null) => SinceReview | undefined
  view: SinceView
}) => {
  const ranged = getRangedLayer({ block, state }, file.path)

  const since = (
    <FileSince
      cursor={state.isLayered ? state.cursor : null}
      getSince={getSince}
      path={file.path}
      view={view}
    />
  )

  return ranged === undefined ? (
    since
  ) : (
    <>
      <RangeBar layer={ranged} moved={block.moved.find((one) => one.address === ranged.address)} />
      {since}
    </>
  )
}

const KIND_SAID: Record<RenderedReviewFile['status'], string> = {
  added: 'New file',
  modified: 'Changed',
  deleted: 'Deleted file',
  renamed: 'Renamed',
  copied: 'Copied',
}

/** What kind of change the file is, then what kind of file when it holds no code to read. */
const getKindSaid = (file: RenderedReviewFile) =>
  [KIND_SAID[file.status], file.isBinary ? 'binary' : '', file.isGenerated ? 'generated' : '']
    .filter(Boolean)
    .join(' · ')

/** A phone's line above the code: the lines it adds and removes, and what kind of change it is. */
const PhoneFileSaid = ({
  file,
  counts,
}: {
  file: RenderedReviewFile
  counts: { added: number; removed: number }
}) => (
  <p className='m-0 flex gap-2 px-4 pt-1 pb-2.5 text-ui text-muted-foreground md:hidden'>
    <LineCounts added={counts.added} className='font-mono' removed={counts.removed} />
    <span>{getKindSaid(file)}</span>
  </p>
)

export { LayerNotes } from './layer-intro'
export { ReviewImage } from './review-image'
export { FileOver, PhoneFileSaid }
