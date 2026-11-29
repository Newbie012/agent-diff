import type { RenderedWordingRow, WordSegment } from './block-types.ts'
import type { WordingRow } from './deck-schema.ts'
import { getOpcodes } from './sequence-matcher.ts'
import type { Opcode } from './sequence-matcher.ts'

const toTokens = (line: string) => line.trim().match(/\S+\s*/gu) ?? []

const toWords = (tokens: readonly string[]) => tokens.map((token) => token.trim())

const toEdgeSplit = (op: WordSegment['op'], text: string): WordSegment[] => {
  const core = text.trim()
  const lead = text.slice(0, text.length - text.trimStart().length)
  const trail = text.slice(text.trimEnd().length)

  return [
    { op: 'same', text: lead },
    { op, text: core },
    { op: 'same', text: core === '' ? '' : trail },
  ]
}

const toOpcodeSegments = (
  before: readonly string[],
  after: readonly string[],
  [tag, beforeLow, beforeHigh, afterLow, afterHigh]: Opcode,
): WordSegment[] => {
  const removed = before.slice(beforeLow, beforeHigh).join('')
  const added = after.slice(afterLow, afterHigh).join('')

  if (tag === 'equal') {
    return [{ op: 'same', text: added }]
  }

  return [...toEdgeSplit('del', removed), ...toEdgeSplit('add', added)]
}

const mergeSegments = (segments: WordSegment[]) =>
  segments
    .filter((segment) => segment.text !== '')
    .reduce<WordSegment[]>((merged, segment) => {
      const last = merged.at(-1)

      if (last?.op === segment.op) {
        merged.splice(-1, 1, { op: last.op, text: last.text + segment.text })

        return merged
      }

      merged.push(segment)

      return merged
    }, [])

const isJoined = (left: WordSegment | undefined, right: WordSegment) =>
  left !== undefined && !/\s$/u.test(left.text) && !/^\s/u.test(right.text)

const spaceSegments = (segments: WordSegment[]) =>
  segments.flatMap((segment, index): WordSegment[] =>
    isJoined(segments[index - 1], segment) ? [{ op: 'same', text: ' ' }, segment] : [segment],
  )

const getWordSegments = (before: string, after: string) => {
  const beforeTokens = toTokens(before)
  const afterTokens = toTokens(after)

  return mergeSegments(
    spaceSegments(
      mergeSegments(
        getOpcodes(toWords(beforeTokens), toWords(afterTokens)).flatMap((opcode) =>
          toOpcodeSegments(beforeTokens, afterTokens, opcode),
        ),
      ),
    ),
  )
}

const toWordingRow = (row: WordingRow): RenderedWordingRow => ({
  label: row.label,
  segments: getWordSegments(row.before, row.after),
})

export { toWordingRow }
