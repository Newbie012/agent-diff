/** The read layers by number, runs joined: "1–3, 5". */
const nameLayers = (groups: readonly { index: number }[]) => {
  const runs: [number, number][] = []

  groups.forEach((group) => {
    const number = group.index + 1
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
