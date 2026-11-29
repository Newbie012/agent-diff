type OpcodeTag = 'equal' | 'replace' | 'delete' | 'insert'

type Opcode = readonly [OpcodeTag, number, number, number, number]

type Match = readonly [number, number, number]

interface Sequences {
  first: readonly string[]
  second: readonly string[]
  positions: Map<string, number[]>
}

interface Range {
  firstLow: number
  firstHigh: number
  secondLow: number
  secondHigh: number
}

interface RunState {
  lengths: Map<number, number>
  best: Match
}

interface OpcodeState {
  opcodes: Opcode[]
  index: number
  position: number
}

const getRange = (start: number, end: number) =>
  Array.from({ length: Math.max(0, end - start) }, (_, index) => start + index)

const getPositions = (sequence: readonly string[]) =>
  sequence.reduce((positions, element, index) => {
    positions.set(element, [...(positions.get(element) ?? []), index])

    return positions
  }, new Map<string, number[]>())

const stepRun = (
  { sequences, range }: { sequences: Sequences; range: Range },
  state: RunState,
  index: number,
): RunState => {
  const lengths = new Map<number, number>()

  const candidates = (sequences.positions.get(sequences.first[index] ?? '') ?? []).filter(
    (position) => position >= range.secondLow && position < range.secondHigh,
  )

  const best = candidates.reduce<Match>((found, position) => {
    const size = (state.lengths.get(position - 1) ?? 0) + 1

    lengths.set(position, size)

    return size > found[2] ? [index - size + 1, position - size + 1, size] : found
  }, state.best)

  return { lengths, best }
}

const extendMatch = (
  { first, second }: Sequences,
  range: Range,
  [start, other, length]: Match,
): Match => {
  let index = start
  let position = other
  let size = length

  while (
    index > range.firstLow &&
    position > range.secondLow &&
    first[index - 1] === second[position - 1]
  ) {
    index -= 1
    position -= 1
    size += 1
  }

  while (
    index + size < range.firstHigh &&
    position + size < range.secondHigh &&
    first[index + size] === second[position + size]
  ) {
    size += 1
  }

  return [index, position, size]
}

const getLongestMatch = (sequences: Sequences, range: Range) => {
  const { best } = getRange(range.firstLow, range.firstHigh).reduce<RunState>(
    (state, index) => stepRun({ sequences, range }, state, index),
    { lengths: new Map(), best: [range.firstLow, range.secondLow, 0] },
  )

  return extendMatch(sequences, range, best)
}

const collectMatches = (sequences: Sequences, range: Range): Match[] => {
  const match = getLongestMatch(sequences, range)
  const [index, position, size] = match

  if (size === 0) {
    return []
  }

  const before = index > range.firstLow && position > range.secondLow
  const after = index + size < range.firstHigh && position + size < range.secondHigh

  return [
    match,
    ...(before
      ? collectMatches(sequences, { ...range, firstHigh: index, secondHigh: position })
      : []),
    ...(after
      ? collectMatches(sequences, { ...range, firstLow: index + size, secondLow: position + size })
      : []),
  ]
}

const compareMatches = (left: Match, right: Match) =>
  left[0] - right[0] || left[1] - right[1] || left[2] - right[2]

const mergeAdjacent = (matches: Match[]) =>
  matches.reduce<Match[]>((merged, match) => {
    const last = merged.at(-1)

    if (last && last[0] + last[2] === match[0] && last[1] + last[2] === match[1]) {
      merged.splice(-1, 1, [last[0], last[1], last[2] + match[2]])

      return merged
    }

    merged.push(match)

    return merged
  }, [])

const getMatchingBlocks = (first: readonly string[], second: readonly string[]): Match[] => {
  const sequences = { first, second, positions: getPositions(second) }
  const range = { firstLow: 0, firstHigh: first.length, secondLow: 0, secondHigh: second.length }

  return [
    ...mergeAdjacent(collectMatches(sequences, range).toSorted(compareMatches)),
    [first.length, second.length, 0],
  ]
}

const getTag = (state: OpcodeState, [index, position]: Match): OpcodeTag | undefined => {
  if (state.index < index && state.position < position) {
    return 'replace'
  }

  if (state.index < index) {
    return 'delete'
  }

  return state.position < position ? 'insert' : undefined
}

const stepOpcodes = (state: OpcodeState, match: Match): OpcodeState => {
  const [index, position, size] = match
  const tag = getTag(state, match)
  const changed: Opcode[] = tag ? [[tag, state.index, index, state.position, position]] : []

  const equal: Opcode[] =
    size > 0 ? [['equal', index, index + size, position, position + size]] : []

  return {
    opcodes: [...state.opcodes, ...changed, ...equal],
    index: index + size,
    position: position + size,
  }
}

const getOpcodes = (first: readonly string[], second: readonly string[]) =>
  getMatchingBlocks(first, second).reduce<OpcodeState>(
    (state, match) => stepOpcodes(state, match),
    {
      opcodes: [],
      index: 0,
      position: 0,
    },
  ).opcodes

export { getOpcodes }
export type { Opcode, OpcodeTag }
