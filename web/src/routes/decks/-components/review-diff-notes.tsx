import { getLayerAt } from '@/lib/review-tree'
import { isChangedIn } from '@/lib/since-review'
import type { SinceReview } from '@/lib/view-types'

import { SinceBar } from './since-bar'

type SinceMode = 'since' | 'full'

/** A file reviewed, then changed: the bar that says so, over either view of it. */
const FileSince = ({
  path,
  view,
  getSince,
  cursor,
}: {
  path: string
  view: {
    modeOf: (path: string) => SinceMode | null
    setMode: (path: string, mode: SinceMode) => void
  }
  getSince: (path: string) => SinceReview | undefined
  /** The cursor in the layers rail, else null. */
  cursor: string | null
}) => {
  const layer = cursor === null ? null : getLayerAt(cursor)
  const told = getSince(path)
  // Only the layers whose part changed read the file as changed since review.
  const since = told !== undefined && isChangedIn(told, layer) ? told : undefined

  return since === undefined ? null : (
    <SinceBar
      mode={view.modeOf(path)}
      onMode={(mode) => {
        view.setMode(path, mode)
      }}
      since={since}
    />
  )
}

export { LayerNotes } from './layer-intro'
export { ReviewImage } from './review-image'
export { FileSince }
