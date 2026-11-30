import { findWord } from './type-hover.ts'

interface Pointer {
  clientX: number
  clientY: number
}

interface CodePoint {
  key: string
  line: number
  column: number
  anchor: { getBoundingClientRect: () => DOMRect; contextElement: Element }
}

const QUIET_TOKENS = '.token.comment, .token.string, .token.number'

const getCaret = ({ clientX, clientY }: Pointer) => {
  const position = document.caretPositionFromPoint(clientX, clientY)

  return position === null ? null : { node: position.offsetNode, offset: position.offset }
}

const getTexts = (code: Element) => {
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
  const texts: Text[] = []

  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node instanceof Text) {
      texts.push(node)
    }
  }

  return texts
}

const getOffset = (texts: Text[], caret: { node: Node; offset: number }) => {
  const at = caret.node instanceof Text ? texts.indexOf(caret.node) : -1

  return at === -1
    ? null
    : texts.slice(0, at).reduce((sum, text) => sum + text.length, 0) + caret.offset
}

const locate = (texts: Text[], offset: number) => {
  let left = offset

  for (const text of texts) {
    if (left <= text.length) {
      return { node: text, at: left }
    }

    left -= text.length
  }

  return null
}

const getRange = (texts: Text[], { start, end }: { start: number; end: number }) => {
  const from = locate(texts, start)
  const to = locate(texts, end)

  if (from === null || to === null) {
    return null
  }

  const range = document.createRange()

  range.setStart(from.node, from.at)
  range.setEnd(to.node, to.at)

  return range
}

const isUnder = (range: Range, { clientX, clientY }: Pointer) =>
  [...range.getClientRects()].some(
    (rect) =>
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom,
  )

const findWordRange = (code: Element, pointer: Pointer) => {
  const caret = getCaret(pointer)

  if (caret === null || caret.node.parentElement?.closest(QUIET_TOKENS) !== null) {
    return null
  }

  const texts = getTexts(code)
  const offset = getOffset(texts, caret)
  const word = offset === null ? null : findWord(code.textContent, offset)
  const range = word === null ? null : getRange(texts, word)

  return word === null || range === null || !isUnder(range, pointer) ? null : { word, range }
}

const findCodePoint = (code: Element, { line, pointer }: { line: number; pointer: Pointer }) => {
  const found = findWordRange(code, pointer)

  if (found === null) {
    return null
  }

  const point: CodePoint = {
    key: `${String(line)}:${String(found.word.start)}`,
    line,
    column: found.word.start,
    anchor: {
      getBoundingClientRect: () => found.range.getBoundingClientRect(),
      contextElement: code,
    },
  }

  return point
}

export { findCodePoint }
export type { CodePoint }
