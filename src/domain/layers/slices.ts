import type { Span } from "./model.ts"
import { sideOf } from "./side.ts"

export type Written = {
  readonly path: string
  readonly side: string
  readonly start: number
  readonly end: number
}

export type Claim = {
  readonly address: string
  readonly spans: ReadonlyArray<Span>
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

const bySpans = (claims: ReadonlyArray<Claim>, written: Written | undefined): number => {
  if (written === undefined) return 0
  const held = claims.findIndex((claim) => holdsWritten(claim.spans, written))
  if (held !== -1) return held
  return Math.max(0, claims.findIndex((claim) => namesPath(claim.spans, written.path)))
}

const stillHolds = (claims: ReadonlyArray<Claim>, claim: Claim, written: Written | undefined): boolean => {
  if (written === undefined) return true
  if (!namesPath(claim.spans, written.path)) return false
  return holdsWritten(claim.spans, written) || !claims.some((other) => holdsWritten(other.spans, written))
}

export const sliceHolding = (
  claims: ReadonlyArray<Claim>,
  written: Written | undefined,
  address?: string,
): number => {
  if (claims.length < 2) return claims.length - 1
  const named = claims.find((claim) => claim.address === address)
  return named !== undefined && stillHolds(claims, named, written) ? claims.indexOf(named) : bySpans(claims, written)
}
