import type { Place, Ticket } from "./model.ts"

const under = (number: number, ticket: Ticket): ReadonlyArray<Place> =>
  Array.from({ length: ticket.count }, (_, at) => ({
    address: `${number}.${at + 1}`,
    number,
    sublayer: at + 1,
  }))

export const placesOf = (count: number, tickets: ReadonlyArray<Ticket>): ReadonlyArray<Place> => {
  const places: Array<Place> = []
  let number = 0
  while (places.length < count) {
    number += 1
    const ticket = tickets.find((one) => one.first === places.length && one.count > 0)
    if (ticket === undefined) places.push({ address: String(number), number })
    else places.push(...under(number, ticket))
  }
  return places.slice(0, count)
}

export const ticketNumber = (places: ReadonlyArray<Place>, ticket: Ticket): number =>
  places[ticket.first]?.number ?? 0
