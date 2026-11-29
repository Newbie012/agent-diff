import type { PointSummary } from './view-types.ts'

const SEPARATORS = /[^\p{L}\p{N}]+/u

const toWords = (text: string) =>
  text
    .toLowerCase()
    .split(SEPARATORS)
    .filter((word) => word !== '')

const hasRun = (words: string[], query: string[]) =>
  words.some((_, start) =>
    query.every((part, offset) => words[start + offset]?.startsWith(part) === true),
  )

const matchesQuery = (point: PointSummary, query: string) => {
  const parts = toWords(query)

  if (parts.length === 0) {
    return true
  }

  return [point.short, point.title, point.num, point.domain].some((field) =>
    hasRun(toWords(field), parts),
  )
}

export { matchesQuery }
