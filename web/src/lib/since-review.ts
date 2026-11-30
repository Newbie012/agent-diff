import type { SinceReview } from './view-types.ts'

/** Whether a file changed since review in this layer (from 0), as adiff names the layers; any change when no layer is open. */
const isChangedIn = (since: SinceReview, layer: number | null) =>
  layer === null || since.layers.includes(layer + 1)

export { isChangedIn }
