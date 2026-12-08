import {
  coverage,
  placesOf,
  ticketNumber,
  type Layers,
  type OutdatedSpan,
  type Split,
  type Ticket,
} from "../domain/layers/index.ts"
import { treeOrder, type Patch } from "../domain/patch/index.ts"
import type { ThreadStand } from "../domain/review/index.ts"

type Sublayer = {
  readonly files: ReadonlyArray<string>
  readonly covered: number
  readonly partial: number
  readonly added: number
  readonly removed: number
  readonly vanished: ReadonlyArray<string>
  readonly read?: ReadonlyArray<string>
  readonly done?: boolean
  readonly sliced?: boolean
  readonly unclaimed?: boolean
  readonly key?: string
  readonly ref?: string
  readonly parent?: string
  readonly at?: string
  readonly from?: string
}

export type ReportedTicket = {
  readonly number: number
  readonly address: string
  readonly title: string
  readonly note: string
  readonly layers: ReadonlyArray<number>
  readonly sublayers: number
  readonly files: ReadonlyArray<string>
  readonly added: number
  readonly removed: number
  readonly covered: number
  readonly partial: number
  readonly vanished: ReadonlyArray<string>
  readonly outdated: ReadonlyArray<OutdatedSpan>
  readonly split: ReadonlyArray<Split>
  readonly stale: boolean
  readonly read?: ReadonlyArray<string>
  readonly done?: boolean
  readonly sublayersDone?: number
  readonly open?: number
  readonly stand?: ThreadStand
  readonly key?: string
  readonly ref?: string
  readonly parent?: string
  readonly at?: string
  readonly from?: string
}

type Told = {
  readonly patches: ReadonlyArray<Patch>
  readonly layers: Layers
  readonly reported: ReadonlyArray<Sublayer>
  readonly outdated: ReadonlyArray<OutdatedSpan>
  readonly stacked?: boolean
  readonly diffs?: ReadonlyArray<ReadonlyArray<Patch>>
}

const unique = (paths: ReadonlyArray<string>): ReadonlyArray<string> => [...new Set(paths)]

const positionsOf = (ticket: Ticket): ReadonlyArray<number> =>
  Array.from({ length: ticket.count }, (_, at) => ticket.first + at + 1)

const under = <One>(positions: ReadonlyArray<number>, layers: ReadonlyArray<One>): ReadonlyArray<One> =>
  layers.filter((_, at) => positions.includes(at + 1))

export const holdsAny = (positions: ReadonlyArray<number>, layers: ReadonlyArray<number>): boolean =>
  layers.some((layer) => positions.includes(layer))

const sum = (counts: ReadonlyArray<number>): number => counts.reduce((total, count) => total + count, 0)

const summed = (held: ReadonlyArray<Sublayer>): Pick<Sublayer, "covered" | "partial"> => ({
  covered: sum(held.map((one) => one.covered)),
  partial: sum(held.map((one) => one.partial)),
})

type RangeOf = Pick<ReportedTicket, "key" | "ref" | "parent" | "at" | "from">

const rangeOf = (layer: Sublayer | undefined): RangeOf =>
  layer?.ref === undefined || layer.at === undefined
    ? {}
    : { key: layer.key ?? layer.ref, ref: layer.ref, parent: layer.parent ?? "", at: layer.at, from: layer.from ?? "" }

const wholeDiff = (told: Told, ticket: Ticket, summary: ReportedTicket): ReportedTicket => {
  const first = told.reported[ticket.first]
  if (told.stacked !== true || first?.sliced !== true) return summary
  const diff = told.diffs?.[ticket.first] ?? []
  const gap = coverage(diff, under(summary.layers, told.layers.layers).filter((one) => one.unclaimed !== true))
  return Object.assign({}, summary, rangeOf(first), {
    files: treeOrder(diff.map((patch) => patch.path)),
    added: sum(diff.map((patch) => patch.added)),
    removed: sum(diff.map((patch) => patch.removed)),
    covered: gap.covered,
    partial: gap.partial,
  })
}

const rolledUp = (told: Told, ticket: Ticket, number: number): ReportedTicket => {
  const positions = positionsOf(ticket)
  const held = under(positions, told.reported)
  const gap = told.stacked === true ? summed(held) : coverage(told.patches, under(positions, told.layers.layers))
  const outdated = told.outdated.filter((span) => positions.includes(span.layer))
  return {
    number,
    address: String(number),
    title: ticket.title,
    note: ticket.note,
    layers: positions,
    sublayers: held.filter((one) => one.unclaimed !== true).length,
    files: unique(held.flatMap((one) => one.files)),
    added: sum(held.map((one) => one.added)),
    removed: sum(held.map((one) => one.removed)),
    covered: gap.covered,
    partial: gap.partial,
    vanished: unique(held.flatMap((one) => one.vanished)),
    outdated,
    split: (told.layers.split ?? []).filter((one) => holdsAny(positions, one.layers)),
    stale: outdated.length > 0,
  }
}

const rolled = (told: Told, ticket: Ticket, number: number): ReportedTicket => wholeDiff(told, ticket, rolledUp(told, ticket, number))

export const ticketsOf = (told: Told): ReadonlyArray<ReportedTicket> => {
  const tickets = told.layers.tickets ?? []
  const places = placesOf(told.layers.layers.length, tickets)
  return tickets.map((ticket) => rolled(told, ticket, ticketNumber(places, ticket)))
}

export const topLevelOf = (layers: Pick<Layers, "tickets"> & { readonly layers: ReadonlyArray<unknown> }): number =>
  placesOf(layers.layers.length, layers.tickets ?? []).at(-1)?.number ?? 0

const readThroughout = (held: ReadonlyArray<Sublayer>, path: string): boolean =>
  held.some((one) => one.files.includes(path)) &&
  held.every((one) => !one.files.includes(path) || one.read?.includes(path) === true)

export const ticketsRead = (
  tickets: ReadonlyArray<ReportedTicket>,
  layers: ReadonlyArray<Sublayer>,
): ReadonlyArray<ReportedTicket> =>
  tickets.map((ticket) => {
    const held = under(ticket.layers, layers)
    const done = held.filter((one) => one.done === true)
    return Object.assign({}, ticket, {
      read: ticket.files.filter((path) => readThroughout(held, path)),
      done: done.length === held.length,
      sublayersDone: done.filter((one) => one.unclaimed !== true).length,
    })
  })
