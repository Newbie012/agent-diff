import { isNear } from "./anchor.ts"
import type { Patch } from "./model.ts"

export type Followed = {
  readonly start: number
  readonly end: number
  readonly outdated: boolean
  readonly paired: boolean
}

type Span = {
  readonly oldStart: number
  readonly oldCount: number
  readonly newStart: number
  readonly newCount: number
}

type Landing = {
  readonly line: number
  readonly touched: boolean
  readonly paired: boolean
}

const MARKER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/

const countOf = (said: string | undefined): number => (said === undefined ? 1 : Number(said))

const spansOf = (diff: Patch): ReadonlyArray<Span> =>
  diff.hunks.flatMap((hunk) => {
    const found = MARKER.exec(hunk.marker)
    if (found === null) return []
    return [
      {
        oldStart: Number(found[1]),
        oldCount: countOf(found[2]),
        newStart: Number(found[3]),
        newCount: countOf(found[4]),
      },
    ]
  })

const changedAt = (span: Span): number => (span.newCount > 0 ? span.newStart : span.newStart + 1)

const isBefore = (span: Span, line: number): boolean =>
  span.oldCount > 0 ? line < span.oldStart : line <= span.oldStart

const isInside = (span: Span, line: number): boolean =>
  span.oldCount > 0 && line >= span.oldStart && line < span.oldStart + span.oldCount

const isOneForOne = (span: Span): boolean => span.oldCount === span.newCount

const readsLike = (line: string | undefined, said: string): boolean =>
  line !== undefined && said.trim().length > 0 && (line === said || isNear(line, said))

const alikeWithin = (span: Span, lines: ReadonlyArray<string>, said: string): number | undefined => {
  const replacing = lines.slice(span.newStart - 1, span.newStart - 1 + span.newCount)
  const exact = replacing.indexOf(said)
  const at = exact !== -1 && said.trim().length > 0 ? exact : replacing.findIndex((line) => readsLike(line, said))
  return at === -1 ? undefined : span.newStart + at
}

const replaced = (span: Span, line: number, lines: ReadonlyArray<string>, said: string): Landing => {
  if (isOneForOne(span)) return { line: span.newStart + (line - span.oldStart), touched: true, paired: true }
  const alike = alikeWithin(span, lines, said)
  return alike === undefined
    ? { line: changedAt(span), touched: true, paired: false }
    : { line: alike, touched: true, paired: true }
}

const landing = (spans: ReadonlyArray<Span>, line: number, lines: ReadonlyArray<string>, said: string): Landing => {
  let shift = 0
  for (const span of spans) {
    if (isBefore(span, line)) return { line: line + shift, touched: false, paired: false }
    if (isInside(span, line)) return replaced(span, line, lines, said)
    shift += span.newCount - span.oldCount
  }
  return { line: line + shift, touched: false, paired: false }
}

const insertedWithin = (spans: ReadonlyArray<Span>, start: number, end: number): boolean =>
  spans.some((span) => span.oldCount === 0 && span.oldStart >= start && span.oldStart < end)

const within = (line: number, length: number): number => Math.max(1, Math.min(line, Math.max(1, length)))

export const followed = (
  diff: Patch,
  range: { readonly start: number; readonly end: number; readonly snippet: string },
  lines: ReadonlyArray<string>,
): Followed => {
  const spans = spansOf(diff)
  const said = range.snippet.split("\n")
  const first = landing(spans, range.start, lines, said[0] ?? "")
  const last = landing(spans, range.end, lines, said[range.end - range.start] ?? "")
  const start = within(first.line, lines.length)
  const end = within(Math.max(first.line, last.line), lines.length)
  const outdated = first.touched || last.touched || insertedWithin(spans, range.start, range.end) ||
    spans.some((span) => span.oldCount > 0 && span.oldStart > range.start && span.oldStart < range.end)
  return { start, end, outdated, paired: first.paired }
}
