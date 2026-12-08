import { Effect, Option } from "effect"
import { placesOf, type Chain, type Layer, type Place, type Range, type Ticket } from "../domain/layers/index.ts"
import { parsePatches } from "../domain/patch/index.ts"
import { AT_ONCE, Git, type Worktree } from "../service/git/index.ts"
import { Store } from "../service/store/index.ts"
import type { Asked } from "./document.ts"
import { MixedLayers, StackGap, UnknownRef, type NamedLayer } from "./error.ts"

const SHORT = 8

type Stacking = {
  readonly layers: ReadonlyArray<Layer>
  readonly tickets?: ReadonlyArray<Ticket>
}

type Asking = Stacking & { readonly asked: ReadonlyArray<Asked> }

type Ended = NamedLayer & { readonly ref: string; readonly at: string }

export type Moved = NamedLayer & {
  readonly ref: string
  readonly was: string
  readonly now: string
}

export type StackEnd = {
  readonly ref: string
  readonly at: string
  readonly head: string
}

export const isStacked = (layers: ReadonlyArray<Layer>): boolean => layers.some((layer) => layer.range !== undefined)

const namedLayers = (stacking: Stacking): ReadonlyArray<NamedLayer> => {
  const places = placesOf(stacking.layers.length, stacking.tickets ?? [])
  return stacking.layers.map((layer, at) => ({ address: places[at]?.address ?? String(at + 1), title: layer.title }))
}

const ticketNamed = (stacking: Stacking, places: ReadonlyArray<Place>, at: number): NamedLayer | undefined => {
  const ticket = (stacking.tickets ?? []).find((one) => at >= one.first && at < one.first + one.count)
  if (ticket === undefined) return undefined
  return { address: String(places[at]?.number ?? ""), title: ticket.title }
}

const linkNames = (stacking: Stacking): ReadonlyArray<NamedLayer> => {
  const places = placesOf(stacking.layers.length, stacking.tickets ?? [])
  const names = namedLayers(stacking)
  return stacking.layers.map((layer, at) => {
    const own = names[at] ?? { address: String(at + 1), title: layer.title }
    return layer.sliced === true ? (ticketNamed(stacking, places, at) ?? own) : own
  })
}

const onceEach = <One extends NamedLayer>(found: ReadonlyArray<One>): ReadonlyArray<One> =>
  found.filter((one, at) => found.findIndex((other) => other.address === one.address) === at)

const said = (layer: NamedLayer): string => `layer ${layer.address}, "${layer.title}"`

const named = (commit: string, name: string): string =>
  commit.startsWith(name) ? commit.slice(0, SHORT) : `${name} (${commit.slice(0, SHORT)})`

const mixed = (missing: ReadonlyArray<NamedLayer>): MixedLayers => {
  const one = missing.length === 1
  return new MixedLayers({
    reason: `${missing.map(said).join(", ")} ${one ? "names" : "name"} no ref while other layers do, and a document is a stack or a slice of the branch's diff, never both. Give ${one ? "it" : "each"} a ref, or take the refs off every layer.`,
    layers: missing,
  })
}

const resolved = Effect.fn("Review.Stack.resolved")(function* (worktree: Worktree, layer: NamedLayer, ref: string) {
  const git = yield* Git
  const found = yield* git.commitOf(worktree.path, ref)
  return yield* Option.match(found, {
    onNone: () =>
      new UnknownRef({
        reason: `${said(layer)}, names ${ref}, and this repository has no branch or commit by that name.`,
        layers: [layer],
        ref,
      }),
    onSome: Effect.succeed,
  })
})

const gap = (layer: NamedLayer, start: Pick<Range, "parent" | "from">, before: Ended): StackGap =>
  new StackGap({
    reason: `${said(layer)}, starts at ${named(start.from, start.parent)}, and ${said(before)}, before it ends at ${named(before.at, before.ref)}. A stack has no gaps: leave out the parent of ${said(layer)} to start it where the layer before it ends.`,
    layers: [before, layer],
    ref: before.at,
    parent: start.from,
  })

const AUTO = "auto"

const bottomOf = Effect.fn("Review.Stack.bottomOf")(function* (worktree: Worktree, ref: string) {
  const store = yield* Store
  const git = yield* Git
  const held = (yield* store.state(worktree.path)).base
  if (held.length > 0 && held !== AUTO) return held
  return yield* git.stackParent(yield* git.repoOf(worktree.path), ref)
})

const startOf = Effect.fn("Review.Stack.startOf")(function* (
  worktree: Worktree,
  layer: NamedLayer,
  asked: Asked,
  before: Ended | undefined,
) {
  const parent = asked.parent
  if (parent === undefined && before !== undefined) return { parent: before.ref, from: before.at }
  const name = parent ?? (yield* bottomOf(worktree, asked.ref ?? ""))
  const start = { parent: name, from: yield* resolved(worktree, layer, name) }
  if (before !== undefined && start.from !== before.at) return yield* gap(layer, start, before)
  return start
})

const rangeOf = Effect.fn("Review.Stack.rangeOf")(function* (
  worktree: Worktree,
  layer: NamedLayer,
  asked: Asked,
  before: Ended | undefined,
) {
  const ref = asked.ref ?? ""
  const at = yield* resolved(worktree, layer, ref)
  const start = yield* startOf(worktree, layer, asked, before)
  return { ref, parent: start.parent, at, from: start.from } satisfies Range
})

const sameLink = (
  layer: Layer,
  name: NamedLayer,
  before: (NamedLayer & { readonly range: Range }) | undefined,
): Range | undefined => (layer.sliced === true && before?.address === name.address ? before.range : undefined)

export const stacked = Effect.fn("Review.Stack.stacked")(function* (worktree: Worktree, asking: Asking) {
  if (!asking.asked.some((one) => one.ref !== undefined)) return asking.layers
  const names = namedLayers(asking)
  const missing = names.filter((_, at) => asking.asked[at]?.ref === undefined)
  if (missing.length > 0) return yield* mixed(missing)
  const links = linkNames(asking)
  const ranged: Array<Layer> = []
  let before: (Ended & { readonly range: Range }) | undefined
  for (const [at, layer] of asking.layers.entries()) {
    const name = links[at] ?? { address: String(at + 1), title: layer.title }
    const range = sameLink(layer, name, before) ?? (yield* rangeOf(worktree, name, asking.asked[at] ?? {}, before))
    ranged.push({ ...layer, range })
    before = { ...name, ref: range.ref, at: range.at, range }
  }
  return ranged
})

const diffOf = Effect.fn("Review.Stack.diffOf")(function* (worktree: Worktree, layer: Layer, context: number) {
  if (layer.range === undefined) return []
  const git = yield* Git
  return parsePatches(yield* git.between(worktree, layer.range.from, layer.range.at, context))
})

const rangeKey = (layer: Layer): string => (layer.range === undefined ? "" : `${layer.range.from}..${layer.range.at}`)

const firstOfEachRange = (layers: ReadonlyArray<Layer>): ReadonlyArray<Layer> => {
  const keys = layers.map(rangeKey)
  return layers.filter((_, at) => keys.indexOf(keys[at] ?? "") === at)
}

export const diffsOf = Effect.fn("Review.Stack.diffsOf")(function* (
  worktree: Worktree,
  layers: ReadonlyArray<Layer>,
  context: number,
) {
  const firsts = firstOfEachRange(layers)
  const read = yield* Effect.forEach(firsts, (layer) => diffOf(worktree, layer, context), { concurrency: AT_ONCE })
  const byKey = new Map(firsts.map((layer, at) => [rangeKey(layer), read[at] ?? []]))
  return layers.map((layer) => byKey.get(rangeKey(layer)) ?? [])
})

const movedOf = Effect.fn("Review.Stack.movedOf")(function* (worktree: Worktree, layer: Layer, name: NamedLayer) {
  if (layer.range === undefined) return []
  const git = yield* Git
  const now = Option.getOrElse(yield* git.commitOf(worktree.path, layer.range.ref), () => "")
  if (now === layer.range.at) return []
  return [{ ...name, ref: layer.range.ref, was: layer.range.at, now } satisfies Moved]
})

export const movedIn = Effect.fn("Review.Stack.movedIn")(function* (worktree: Worktree, stacking: Stacking) {
  const names = linkNames(stacking)
  const found = yield* Effect.forEach(
    stacking.layers,
    (layer, at) => movedOf(worktree, layer, names[at] ?? { address: String(at + 1), title: layer.title }),
    { concurrency: AT_ONCE },
  )
  return onceEach(found.flat())
})

export const bottomIn = (layers: ReadonlyArray<Layer>): string =>
  layers.find((layer) => layer.range !== undefined)?.range?.parent ?? ""

export const endOf = Effect.fn("Review.Stack.endOf")(function* (worktree: Worktree, layers: ReadonlyArray<Layer>) {
  const last = layers.findLast((layer) => layer.range !== undefined)?.range
  if (last === undefined) return Option.none<StackEnd>()
  const git = yield* Git
  const head = Option.getOrElse(yield* git.commitOf(worktree.path, "HEAD"), () => worktree.head)
  if (head.startsWith(last.at) || last.at.startsWith(head)) return Option.none<StackEnd>()
  return Option.some({ ref: last.ref, at: last.at, head } satisfies StackEnd)
})

type Linked = {
  readonly layers: ReadonlyArray<Layer>
  readonly chain?: Chain
}

const commitNamed = Effect.fn("Review.Stack.commitNamed")(function* (worktree: Worktree, ref: string) {
  const git = yield* Git
  return Option.getOrUndefined(yield* git.commitOf(worktree.path, ref))
})

const linkedRange = Effect.fn("Review.Stack.linkedRange")(function* (worktree: Worktree, range: Range) {
  const git = yield* Git
  const [at, below] = yield* Effect.all([commitNamed(worktree, range.ref), commitNamed(worktree, range.parent)])
  if (at === undefined) return range
  const start = below ?? range.from
  const met = yield* git.sharedWith(yield* git.repoOf(worktree.path), start, at)
  return { ...range, at, from: met.length > 0 ? met : start } satisfies Range
})

const linkedLayer = (worktree: Worktree) => (layer: Layer) =>
  layer.range === undefined
    ? Effect.succeed(layer)
    : Effect.map(linkedRange(worktree, layer.range), (range): Layer => ({ ...layer, range }))

export const following = <Held extends Linked>(worktree: Worktree, held: Held): Effect.Effect<Held, never, Git> =>
  held.chain === undefined
    ? Effect.succeed(held)
    : Effect.map(
        Effect.forEach(held.layers, linkedLayer(worktree), { concurrency: AT_ONCE }),
        (layers): Held => ({ ...held, layers }),
      )

export const heldLayers = Effect.fn("Review.Stack.heldLayers")(function* (worktree: Worktree) {
  const store = yield* Store
  const found = yield* store.layers(worktree.path)
  if (Option.isNone(found)) return []
  return (yield* following(worktree, found.value)).layers
})

export type Behind = NamedLayer & {
  readonly ref: string
  readonly parent: string
}

const behindOf = Effect.fn("Review.Stack.behindOf")(function* (worktree: Worktree, layer: Layer, name: NamedLayer) {
  if (layer.range === undefined) return []
  const below = yield* commitNamed(worktree, layer.range.parent)
  if (below === undefined || below === layer.range.from) return []
  return [{ ...name, ref: layer.range.ref, parent: layer.range.parent } satisfies Behind]
})

export const behindIn = Effect.fn("Review.Stack.behindIn")(function* (
  worktree: Worktree,
  stacking: Stacking & { readonly chain?: Chain },
) {
  if (stacking.chain === undefined) return []
  const names = linkNames(stacking)
  const found = yield* Effect.forEach(
    stacking.layers,
    (layer, at) => behindOf(worktree, layer, names[at] ?? { address: String(at + 1), title: layer.title }),
    { concurrency: AT_ONCE },
  )
  return onceEach(found.flat())
})
