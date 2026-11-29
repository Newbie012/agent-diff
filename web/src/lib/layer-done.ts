import type { LayerFields, ReviewLayer } from './view-types.ts'

/**
 * The layer to read next: by its title, and with its address once the branch has tickets. The
 * files in no layer have no number anywhere else, so they go by their title alone.
 */
const nameNext = (layer: ReviewLayer, told: LayerFields) =>
  told.tickets.length === 0 || layer.isRemainder ? layer.title : `${layer.address} ${layer.title}`

/**
 * What to say once adiff answers a mark: "Layer 3 read · Next: Invitations and reminders" when the
 * answer calls layer `index` done and it was not before, else nothing. A part read inside a ticket
 * says its own address ("Layer 2.2 read"); the part that finishes the ticket says the ticket's
 * ("Layer 2 read") and nothing for itself.
 */
const getDoneSaid = (
  before: LayerFields,
  { after, index }: { after: LayerFields | null; index: number },
) => {
  const now = after?.layers[index]

  if (after === null || now?.isDone !== true || before.layers[index]?.isDone === true) {
    return null
  }

  const ticket = after.tickets.find((one) => one.number === now.ticket)
  const wasDone = before.tickets.find((one) => one.number === now.ticket)?.isDone === true
  const finished = ticket !== undefined && ticket.isDone && !wasDone ? ticket : undefined

  const from =
    finished === undefined ? index : Math.max(index, ...finished.layers.map((at) => at - 1))

  const next = after.layers.find((layer, at) => at > from && layer.files.length > 0)

  return {
    title: `Layer ${finished?.address ?? now.address} read`,
    description: next === undefined ? 'Every layer is read' : `Next: ${nameNext(next, after)}`,
  }
}

export { getDoneSaid }
