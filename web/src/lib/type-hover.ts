import * as v from 'valibot'

const BLOB = /^(?:[0-9a-f]{7,64})?$/u
const TYPED_FILE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/u
const WORD = /[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*/gu

const typeHoverSchema = v.object({
  place: v.string(),
  branch: v.string(),
  path: v.pipe(v.string(), v.minLength(1)),
  line: v.pipe(v.number(), v.integer(), v.minValue(1)),
  column: v.pipe(v.number(), v.integer(), v.minValue(0)),
  /** The version on screen, by its git blob: a layer of a stack shows the file as it was there. */
  blob: v.optional(v.pipe(v.string(), v.regex(BLOB)), ''),
})

type TypeHoverRequest = v.InferOutput<typeof typeHoverSchema>

interface TypeHover {
  display: string
  html: string
  /** The JSDoc's prose; its tags come apart in `tags`. */
  documentation: string
  tags: { name: string; text: string }[]
  definition: { path: string; line: number } | null
}

const isTypedPath = (path: string) => TYPED_FILE.test(path)

const findWord = (text: string, offset: number) => {
  const words = [...text.matchAll(WORD)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }))

  return (
    words.find((word) => word.start <= offset && offset < word.end) ??
    words.find((word) => word.end === offset) ??
    null
  )
}

export { findWord, isTypedPath, typeHoverSchema }
export type { TypeHover, TypeHoverRequest }
