import * as v from 'valibot'

/** A chain's group in a layer, and the layer's files it holds, in reading order. */
const groupSchema = v.object({
  title: v.string(),
  note: v.optional(v.string()),
  files: v.array(v.string()),
})

/** A layer whose ref resolves to another commit than the one the order recorded. */
const movedSchema = v.object({
  address: v.string(),
  title: v.string(),
  ref: v.string(),
  was: v.string(),
  now: v.string(),
})

/** The stack's last ref stops short of the branch's head. */
const stackEndSchema = v.object({ ref: v.string(), at: v.string(), head: v.string() })

export { groupSchema, movedSchema, stackEndSchema }
