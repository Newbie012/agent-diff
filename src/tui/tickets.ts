import { REMAINDER_TITLE } from "../domain/layers/index.ts"
import type { ReportedTicket } from "../review/index.ts"
import { layerFiles } from "./files.ts"
import { onLayers, selectedLayer, type TuiState } from "./state.ts"

export const ticketOf = (state: TuiState, layerIndex: number): ReportedTicket | undefined => {
  const number = state.layers[layerIndex]?.ticket
  return number === undefined ? undefined : state.tickets.find((ticket) => ticket.number === number)
}

export const partsOf = (ticket: ReportedTicket): ReadonlyArray<number> =>
  ticket.layers.map((position) => position - 1)

export const firstPart = (ticket: ReportedTicket): number => (ticket.layers[0] ?? 1) - 1

export const lastPart = (ticket: ReportedTicket): number => (ticket.layers.at(-1) ?? 1) - 1

export const ticketShut = (state: TuiState, ticket: ReportedTicket): boolean =>
  state.shutTickets.includes(ticket.number)

export const addressOf = (state: TuiState, layerIndex: number): string =>
  state.layers[layerIndex]?.address ?? String(layerIndex + 1)

const topLevelOf = (state: TuiState): number =>
  Math.max(
    0,
    ...state.layers
      .filter((layer) => !layer.unclaimed)
      .map((layer) => layer.ticket ?? Number(layer.address)),
  )

export const layerPlaceSaid = (state: TuiState): string => {
  const layer = onLayers(state) ? selectedLayer(state) : undefined
  if (layer === undefined) return ""
  if (layer.unclaimed) return REMAINDER_TITLE
  const top = `layer ${layer.ticket ?? layer.address} of ${topLevelOf(state)}`
  const ticket = ticketOf(state, state.layerIndex)
  return ticket === undefined ? top : `${top} · part ${layer.sublayer ?? 1} of ${ticket.sublayers}`
}

export const fileInLayerSaid = (state: TuiState): string => {
  const layer = onLayers(state) ? selectedLayer(state) : undefined
  if (layer === undefined || layer.unclaimed) return ""
  const files = layerFiles(state, state.layerIndex)
  const at = files.indexOf(state.patchIndex)
  if (at === -1) return ""
  return `${at + 1} of ${files.length} in layer ${layer.address}`
}

export const nextLayerSaid = (state: TuiState, layerIndex: number): string => {
  const next = state.layers[layerIndex]
  if (next === undefined) return ""
  if (next.unclaimed) return ` · next ${REMAINDER_TITLE}`
  return ` · next ${next.address} ${next.title}`
}
