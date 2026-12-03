import type { SinceReview } from './view-types.ts'

/** Whether a file changed since review in this layer (from 0), as adiff names the layers; any change when no layer is open. */
const isChangedIn = (since: SinceReview, layer: number | null) =>
  layer === null || since.layers.includes(layer + 1)

/**
 * What changed since review when it is only imports and renames, "imports, renamed", as the
 * terminal's rail says it; null when anything else changed or adiff did not tell.
 */
const getMechanicalKinds = (since: SinceReview | undefined) => {
  const changes = since?.changes

  if (changes === undefined || changes.other > 0) {
    return null
  }

  const kinds = [
    changes.imports > 0 ? 'imports' : null,
    changes.renamed.length > 0 ? 'renamed' : null,
  ].filter((kind) => kind !== null)

  return kinds.length === 0 ? null : kinds.join(', ')
}

export { getMechanicalKinds, isChangedIn }
