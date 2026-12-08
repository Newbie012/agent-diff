import { Effect, Option } from "effect"
import { isPattern, REMAINDER_TITLE, type Chain, type Group, type Layer, type LayerBlock, type Side, type Span, type Ticket } from "../domain/layers/index.ts"
import { MalformedLayers } from "./error.ts"

type LayerInput = {
  readonly title?: unknown
  readonly note?: unknown
  readonly blocks?: unknown
  readonly spans?: unknown
  readonly layers?: unknown
  readonly ref?: unknown
  readonly parent?: unknown
  readonly unclaimed?: unknown
}

export type Asked = {
  readonly ref?: string
  readonly parent?: string
}

export type LayersDocument = {
  readonly summary: string
  readonly layers: ReadonlyArray<Layer>
  readonly tickets: ReadonlyArray<Ticket>
  readonly asked: ReadonlyArray<Asked>
  readonly chain?: Chain
}

const tidyPath = (path: string): string => path.replace(/^\.\/+/, "").replace(/^\/+/, "")

const SIDES: ReadonlySet<unknown> = new Set([undefined, "old", "new"])

const sideFault = (span: Partial<Span>): string | undefined =>
  SIDES.has(span.side) ? undefined : `the span on ${span.path} says side ${String(span.side)}, and a side is old or new`

const spanFault = (value: unknown): string | undefined => {
  const span = value as Partial<Span> | undefined
  if (typeof span?.path !== "string" || span.path.trim().length === 0) {
    return "a span needs a path"
  }
  if (!Number.isInteger(span.start) || !Number.isInteger(span.end)) {
    return `the span on ${span.path} needs whole numbers for start and end`
  }
  const start = span.start as number
  const end = span.end as number
  if (start < 1) return `the span on ${span.path} starts at ${start}, and lines count from 1`
  if (end < start) return `the span on ${span.path} ends at ${end}, before it starts at ${start}`
  return sideFault(span)
}

const blockFault = (value: unknown): string | undefined => {
  const block = value as { kind?: unknown; markdown?: unknown } | undefined
  if (block?.kind === "prose") {
    return typeof block.markdown === "string" ? undefined : "a prose block needs markdown"
  }
  if (block?.kind !== "code") return `a block needs a kind of prose or code, not ${String(block?.kind)}`
  return spanFault(value)
}

const onOldSide = (side: Side | undefined): { readonly side?: Side } => (side === "old" ? { side } : {})

const codeBlockOf = (span: Span): LayerBlock => ({
  kind: "code",
  path: tidyPath(span.path),
  start: span.start,
  end: span.end,
  ...onOldSide(span.side),
})

const tidyBlock = (block: LayerBlock): LayerBlock => (block.kind === "code" ? codeBlockOf(block) : block)

const blocksOf = (layer: LayerInput): ReadonlyArray<LayerBlock> => {
  const note =
    typeof layer.note === "string" && layer.note.trim().length > 0
      ? [{ kind: "prose" as const, markdown: layer.note }]
      : []
  const given = Array.isArray(layer.blocks) ? layer.blocks.map(tidyBlock) : []
  const spans = Array.isArray(layer.spans) ? (layer.spans as ReadonlyArray<Span>) : []
  return [...note, ...given, ...spans.map(codeBlockOf)]
}

const titleOf = (layer: LayerInput): string | undefined =>
  typeof layer.title === "string" && layer.title.trim().length > 0 ? layer.title.trim() : undefined

const named = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined

const rangeFault = (layer: LayerInput): string | undefined => {
  if (layer.ref !== undefined && named(layer.ref) === undefined) {
    return "names a ref that is not a branch or a commit. Give ref as a branch name or a sha"
  }
  if (layer.parent === undefined) return undefined
  if (named(layer.parent) === undefined) {
    return "names a parent that is not a branch or a commit. Give parent as a branch name or a sha"
  }
  return layer.ref === undefined ? "names a parent and no ref. Give it the ref it ends at" : undefined
}

const layerFault = (layer: LayerInput, address: string): string | undefined => {
  const title = titleOf(layer)
  if (title === undefined) return `layer ${address} needs a title`
  const said = `layer ${address}, "${title}",`
  const blocks = Array.isArray(layer.blocks) ? layer.blocks : []
  const spans = Array.isArray(layer.spans) ? layer.spans : []
  const fault = [rangeFault(layer), ...blocks.map(blockFault), ...spans.map(spanFault)].find(
    (one) => one !== undefined,
  )
  if (fault !== undefined) return `${said} ${fault}`
  if (blocks.length === 0 && spans.length === 0 && layer.ref === undefined) {
    return `${said} needs at least one span or block, or a ref`
  }
  return undefined
}

const inputOf = (value: unknown): LayerInput => value ?? {}

const isRemainder = (value: unknown): boolean => {
  const input = inputOf(value)
  return input.unclaimed === true || titleOf(input) === REMAINDER_TITLE
}

const sublayersOf = (ticket: LayerInput): ReadonlyArray<unknown> =>
  Array.isArray(ticket.layers) ? ticket.layers.filter((one) => !isRemainder(one)) : []

const carries = (value: unknown): boolean => Array.isArray(value) && value.length > 0

const holdsCode = (entry: LayerInput): boolean => carries(entry.spans) || carries(entry.blocks)

const nests = (entry: LayerInput): boolean => {
  if (entry.layers === undefined) return false
  return carries(entry.layers) || !holdsCode(entry)
}

const nestingFault = (ticket: LayerInput, said: string): string | undefined => {
  const range = rangeFault(ticket)
  if (range !== undefined) return `${said} ${range}`
  if (holdsCode(ticket)) {
    return `${said} holds sublayers and code of its own, and a layer that holds sublayers keeps its code in them. Move its spans and blocks into a sublayer.`
  }
  const held = sublayersOf(ticket).length
  if (held > 1) return undefined
  const holding = held === 0 ? "holds no sublayers" : "holds one sublayer"
  return `${said} ${holding}, and a layer that holds sublayers needs two or more. Give it a second sublayer, or write it as a plain layer with its own spans.`
}

type Above = { readonly number: number; readonly title: string; readonly ranged: boolean }

const namesRange = (layer: LayerInput): boolean => layer.ref !== undefined || layer.parent !== undefined

const rangedTwiceFault = (sublayer: LayerInput, address: string, above: Above): string =>
  `layer ${address}, "${titleOf(sublayer) ?? ""}", names a ref under layer ${above.number}, "${above.title}", which names one for all its sublayers. Take the ref and parent off layer ${address} so it slices the diff of layer ${above.number} by its spans, or take them off layer ${above.number} and give each of its sublayers its own.`

const sublayerFault = (sublayer: LayerInput, address: string, above: Above): string | undefined => {
  if (!nests(sublayer)) {
    return above.ranged && namesRange(sublayer) ? rangedTwiceFault(sublayer, address, above) : layerFault(sublayer, address)
  }
  const title = titleOf(sublayer)
  const said = title === undefined ? `layer ${address}` : `layer ${address}, "${title}",`
  return `${said} holds layers of its own, and sublayers nest one level deep. List them under layer ${above.number}, beside it.`
}

const ticketFault = (ticket: LayerInput, number: number): string | undefined => {
  const title = titleOf(ticket)
  if (title === undefined) return `layer ${number} needs a title`
  const fault = nestingFault(ticket, `layer ${number}, "${title}",`)
  if (fault !== undefined) return fault
  const above: Above = { number, title, ranged: namesRange(ticket) }
  return sublayersOf(ticket)
    .map((one, at) => sublayerFault(inputOf(one), `${number}.${at + 1}`, above))
    .find((said) => said !== undefined)
}

const entryFault = (entry: LayerInput, at: number): string | undefined =>
  nests(entry) ? ticketFault(entry, at + 1) : layerFault(entry, String(at + 1))

type Entry = { readonly input: LayerInput; readonly sliced: boolean }

const layerOf = (entry: Entry): Layer => ({
  title: titleOf(entry.input) ?? "",
  blocks: blocksOf(entry.input),
  ...(entry.sliced ? { sliced: true } : {}),
})

const plainEntry = (input: LayerInput): Entry => ({ input, sliced: false })

const slicing =
  (ticket: LayerInput) =>
  (sublayer: LayerInput): Entry =>
    namesRange(ticket) ? { input: { ...sublayer, ref: ticket.ref, parent: ticket.parent }, sliced: true } : plainEntry(sublayer)

const askedOf = (layer: LayerInput): Asked => {
  const ref = named(layer.ref)
  const parent = named(layer.parent)
  return { ...(ref === undefined ? {} : { ref }), ...(parent === undefined ? {} : { parent }) }
}

const noteOf = (ticket: LayerInput): string => (typeof ticket.note === "string" ? ticket.note.trim() : "")

const flattened = (entries: ReadonlyArray<LayerInput>): Omit<LayersDocument, "summary"> => {
  const inputs: Array<Entry> = []
  const tickets: Array<Ticket> = []
  for (const entry of entries) {
    if (!nests(entry)) {
      inputs.push(plainEntry(entry))
      continue
    }
    const held = sublayersOf(entry).map(inputOf).map(slicing(entry))
    tickets.push({ title: titleOf(entry) ?? "", note: noteOf(entry), first: inputs.length, count: held.length })
    inputs.push(...held)
  }
  return { layers: inputs.map(layerOf), tickets, asked: inputs.map((one) => askedOf(one.input)) }
}

const parsed = (text: string): Option.Option<Record<string, unknown>> => {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === "object" && value !== null
      ? Option.some(value as Record<string, unknown>)
      : Option.none()
  } catch {
    return Option.none()
  }
}

type ChainInput = {
  readonly base?: unknown
  readonly groups?: unknown
  readonly branches?: unknown
}

type LinkInput = { readonly branch?: unknown; readonly title?: unknown; readonly note?: unknown }

const linkFault = (link: LinkInput, at: number): string | undefined => {
  if (named(link.branch) === undefined) return `layer ${at + 1} of the chain needs a branch`
  return named(link.title) === undefined ? `layer ${at + 1}, ${String(link.branch)}, needs a title` : undefined
}

const groupFault = (value: unknown, at: number): string | undefined => {
  const group = value as { title?: unknown; match?: unknown } | undefined
  if (named(group?.title) === undefined) return `group ${at + 1} of the chain needs a title`
  const match = group?.match
  if (typeof match === "string" && match.length > 0 && isPattern(match)) return undefined
  return `group ${at + 1}, "${String(group?.title)}", needs a match that is a regular expression, not ${String(match)}`
}

const listOf = (value: unknown): ReadonlyArray<unknown> => (Array.isArray(value) ? value : [])

const chainFault = (chain: ChainInput): string | undefined => {
  const links = listOf(chain.branches)
  if (links.length === 0) return "the chain needs a branches array with one branch or more"
  if (chain.base !== undefined && named(chain.base) === undefined) return "the chain names a base that is not a branch or a commit"
  return [
    ...links.map((one, at) => linkFault(inputOf(one) as LinkInput, at)),
    ...listOf(chain.groups).map(groupFault),
  ].find((said) => said !== undefined)
}

const groupOf = (value: unknown): Group => {
  const group = value as { title: string; note?: unknown; match: string }
  const note = named(group.note)
  return { title: group.title.trim(), ...(note === undefined ? {} : { note }), match: group.match }
}

const linkedLayer = (base: string | undefined) => (value: unknown, at: number): LayerInput => {
  const link = value as { branch: string; title: string; note?: unknown }
  const parent = at === 0 && base !== undefined ? { parent: base } : {}
  return { title: link.title, note: link.note, ref: link.branch, ...parent }
}

const readChain = (summary: string, chain: ChainInput): Effect.Effect<LayersDocument, MalformedLayers> => {
  const fault = chainFault(chain)
  if (fault !== undefined) return Effect.fail(new MalformedLayers({ reason: fault }))
  const entries = listOf(chain.branches).map(linkedLayer(named(chain.base)))
  return Effect.succeed({ summary, ...flattened(entries), chain: { groups: listOf(chain.groups).map(groupOf) } })
}

const summaryIn = (document: Record<string, unknown>): string => {
  const summary = document["summary"]
  return typeof summary === "string" ? summary : ""
}

export const readLayers = Effect.fn("Review.Layers.readLayers")(function* (text: string) {
  const document = yield* Option.match(parsed(text), {
    onNone: () => new MalformedLayers({ reason: "the layers is not a JSON object" }),
    onSome: Effect.succeed,
  })
  const chain = document["chain"]
  if (chain !== undefined && document["layers"] !== undefined) {
    return yield* new MalformedLayers({ reason: "the document names both a chain and layers; give one of them" })
  }
  if (typeof chain === "object" && chain !== null) return yield* readChain(summaryIn(document), chain)
  const raw = document["layers"]
  if (!Array.isArray(raw) || raw.length === 0) {
    return yield* new MalformedLayers({ reason: "the document needs a layers array" })
  }
  const entries = raw.map(inputOf)
  const fault = entries.map(entryFault).find((said) => said !== undefined)
  if (fault !== undefined) return yield* new MalformedLayers({ reason: fault })
  return { summary: summaryIn(document), ...flattened(entries) } satisfies LayersDocument
})
