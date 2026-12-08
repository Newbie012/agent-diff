import type { Option } from "effect"

export type Side = "old" | "new"

export type LayerBlock =
  | { readonly kind: "prose"; readonly markdown: string }
  | {
      readonly kind: "code"
      readonly path: string
      readonly start: number
      readonly end: number
      readonly side?: Side
      readonly text?: string
    }

export type Range = {
  readonly ref: string
  readonly parent: string
  readonly at: string
  readonly from: string
}

export type Layer = {
  readonly title: string
  readonly blocks: ReadonlyArray<LayerBlock>
  readonly range?: Range
  readonly sliced?: boolean
  readonly unclaimed?: boolean
}

export type Ticket = {
  readonly title: string
  readonly note: string
  readonly first: number
  readonly count: number
}

export type Place = {
  readonly address: string
  readonly number: number
  readonly sublayer?: number
}

export type Group = {
  readonly title: string
  readonly note?: string
  readonly match: string
}

export type Chain = {
  readonly groups: ReadonlyArray<Group>
}

export type Layers = {
  readonly version: number
  readonly head: string
  readonly base: string
  readonly parent: Option.Option<number>
  readonly written: string
  readonly summary: string
  readonly layers: ReadonlyArray<Layer>
  readonly tickets?: ReadonlyArray<Ticket>
  readonly blobs?: Readonly<Record<string, string>>
  readonly split?: ReadonlyArray<Split>
  readonly chain?: Chain
}

export type Split = {
  readonly path: string
  readonly name: string
  readonly start: number
  readonly end: number
  readonly layers: ReadonlyArray<number>
}

export type OutdatedSpan = {
  readonly layer: number
  readonly path: string
  readonly start: number
  readonly end: number
}

export type Declaration = {
  readonly name: string
  readonly start: number
  readonly end: number
}

export type Span = {
  readonly path: string
  readonly start: number
  readonly end: number
  readonly side?: Side
}

export type ProseAnchor = {
  readonly path: string
  readonly line: number
  readonly markdown: string
  readonly after: boolean
}

export type LineCount = {
  readonly added: number
  readonly removed: number
}

export type Coverage = {
  readonly total: number
  readonly covered: number
  readonly partial: number
  readonly missing: ReadonlyArray<Span>
}

export type LayersStatus = {
  readonly version: number
  readonly parent: Option.Option<number>
  readonly stale: boolean
  readonly layersHead: string
  readonly branchHead: string
  readonly uncovered: ReadonlyArray<Span>
  readonly vanished: ReadonlyArray<string>
  readonly covered: number
  readonly partial: number
  readonly total: number
}

export const REMAINDER_TITLE = "not in any layer"
