interface ReviewPlace {
  repo: string
  base: string | undefined
}

/** The repository and base a review reads, in one string that a link and a key can carry. */
const toPlace = ({ repo, base }: ReviewPlace) =>
  new URLSearchParams(base === undefined ? { repo } : { repo, base }).toString()

const readPlace = (place: string): ReviewPlace => {
  const query = new URLSearchParams(place)

  return { repo: query.get('repo') ?? '', base: query.get('base') ?? undefined }
}

export { readPlace, toPlace }
export type { ReviewPlace }
