const ADHOC_DECK = '~'

interface AdhocPlace {
  repo: string
  base: string | undefined
}

const toAdhocPoint = ({ repo, base }: AdhocPlace) =>
  new URLSearchParams(base === undefined ? { repo } : { repo, base }).toString()

const readAdhocPoint = (point: string): AdhocPlace => {
  const query = new URLSearchParams(point)

  return { repo: query.get('repo') ?? '', base: query.get('base') ?? undefined }
}

export { ADHOC_DECK, readAdhocPoint, toAdhocPoint }
export type { AdhocPlace }
