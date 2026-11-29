/** The read layers by their numbers, runs joined: "1–3, 5". A ticket counts as its own number. */
const nameLayers = (numbers: readonly number[]) => {
  const runs: [number, number][] = []

  numbers.forEach((number) => {
    const run = runs.at(-1)

    if (run?.[1] === number - 1) {
      run[1] = number
    } else {
      runs.push([number, number])
    }
  })

  return runs
    .map(([from, to]) => (from === to ? String(from) : `${String(from)}–${String(to)}`))
    .join(', ')
}

export { nameLayers }
