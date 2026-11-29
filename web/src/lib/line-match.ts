const LOOSE_MATCH = 6

const isBlank = (line: string) => line.trim() === ''

const norm = (text: string) =>
  text
    .replaceAll('…', ' ')
    .replaceAll('{ }', ' ')
    .replaceAll(/\s+/gu, ' ')
    .trim()
    .replace(/[ ,]+$/u, '')

const matches = (snippet: string, line: string) => {
  const left = norm(snippet)
  const right = norm(line)

  if (left === '' || right === '') {
    return false
  }

  return left === right || (left.length > LOOSE_MATCH && right.includes(left))
}

const find = (lines: readonly string[], text: string, start = 0) => {
  const index = lines.findIndex((line, position) => position >= start && matches(text, line))

  return index === -1 ? null : index
}

export { find, isBlank, norm }
