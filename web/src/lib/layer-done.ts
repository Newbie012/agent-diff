import type { ReviewLayer } from './view-types.ts'

/**
 * What to say once adiff answers a mark: "Layer 3 read · Next: Invitations and reminders" when the
 * answer calls layer `index` done and it was not before, else nothing.
 */
const getDoneSaid = (
  before: readonly ReviewLayer[],
  { after, index }: { after: readonly ReviewLayer[] | null; index: number },
) => {
  const now = after?.[index]

  if (after === null || now?.isDone !== true || before[index]?.isDone === true) {
    return null
  }

  const next = after.find((layer, at) => at > index && layer.files.length > 0)

  return {
    title: `Layer ${String(index + 1)} read`,
    description: next === undefined ? 'Every layer is read' : `Next: ${next.title}`,
  }
}

export { getDoneSaid }
