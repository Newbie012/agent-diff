import type { Span } from "./model.ts"
import { sideOf } from "./side.ts"

export type Written = {
  readonly path: string
  readonly side: string
  readonly start: number
  readonly end: number
}

const holdsWritten = (spans: ReadonlyArray<Span>, written: Written): boolean =>
  spans.some(
    (span) =>
      span.path === written.path &&
      sideOf(span) === written.side &&
      written.start <= span.end &&
      written.end >= span.start,
  )

const namesPath = (spans: ReadonlyArray<Span>, path: string): boolean => spans.some((span) => span.path === path)

export const sliceHolding = (claims: ReadonlyArray<ReadonlyArray<Span>>, written: Written | undefined): number => {
  if (claims.length === 0) return -1
  if (claims.length === 1 || written === undefined) return 0
  const held = claims.findIndex((spans) => holdsWritten(spans, written))
  if (held !== -1) return held
  return Math.max(0, claims.findIndex((spans) => namesPath(spans, written.path)))
}
