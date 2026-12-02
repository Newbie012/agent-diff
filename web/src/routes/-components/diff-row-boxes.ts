const ROW = '[data-review-row]'
const ROWS = '[data-review-rows]'
const CHUNK = 'diff-chunk'
const HEAD = '[data-review-head]'
const PINNED = '[data-scope-line]'
const COVERED_PX = 1
const HALF = 2
const SAMPLED_ROWS = 50

const getRowIndex = (row: HTMLElement) => Number(row.dataset['reviewRow'] ?? '')

const getChunks = (grid: Element) =>
  [...grid.children].filter((child): child is HTMLElement => child.classList.contains(CHUNK))

const getGrid = (container: HTMLElement) => container.querySelector<HTMLElement>(ROWS)

/** The chunks that reach into the band, by their own boxes. */
const getChunksIn = (chunks: HTMLElement[], { from, to }: { from: number; to: number }) =>
  chunks.filter((chunk) => {
    const box = chunk.getBoundingClientRect()

    return box.bottom > from && box.top < to
  })

const getRowsIn = (chunks: HTMLElement[]) =>
  chunks.flatMap((chunk) => [...chunk.querySelectorAll<HTMLElement>(ROW)])

/** The pinned scope lines, found in the file's header where they sit, never across the rows. */
const getPinned = (container: HTMLElement) => [
  ...(container.querySelector(HEAD)?.querySelectorAll<HTMLElement>(PINNED) ?? []),
]

const getHeadBottom = (container: HTMLElement) => {
  const head = container.querySelector(HEAD)
  const box = (head ?? container).getBoundingClientRect()

  return head === null ? box.top : box.bottom
}

const getLineHeight = (container: HTMLElement, rows: HTMLElement[]) => {
  const [pinned] = getPinned(container)

  if (pinned !== undefined) {
    return pinned.getBoundingClientRect().height
  }

  const heights = rows.slice(0, SAMPLED_ROWS).map((row) => row.getBoundingClientRect().height)

  return heights.length === 0 ? 0 : Math.min(...heights)
}

const getRowAt = (count: number, bottomOf: (row: number) => number, at: number) => {
  let low = 0
  let high = count

  while (low < high) {
    const middle = Math.floor((low + high) / HALF)
    const isBelow = bottomOf(middle) > at

    low = isBelow ? low : middle + 1
    high = isBelow ? middle : high
  }

  return low
}

const getStackBottom = (container: HTMLElement) =>
  Math.max(
    getHeadBottom(container),
    ...getPinned(container).map((line) => line.getBoundingClientRect().bottom),
  )

/** The first row whose bottom is below the line, looking only in the chunk that holds it. */
const getRowBelow = (grid: Element, at: number) => {
  const chunks = getChunks(grid)
  const chunkBottom = (chunk: number) => chunks[chunk]?.getBoundingClientRect().bottom ?? 0
  const chunkAt = getRowAt(chunks.length, chunkBottom, at)
  const rows = getRowsIn(chunks.slice(chunkAt, chunkAt + HALF))
  const bottomOf = (row: number) => rows[row]?.getBoundingClientRect().bottom ?? 0

  return rows[getRowAt(rows.length, bottomOf, at)] ?? null
}

const getTopRow = (container: HTMLElement) => {
  const grid = getGrid(container)

  return grid === null ? null : getRowBelow(grid, getStackBottom(container) + COVERED_PX)
}

const getHeadHeight = (container: HTMLElement) =>
  container.querySelector(HEAD)?.getBoundingClientRect().height ?? 0

export {
  CHUNK,
  COVERED_PX,
  getChunks,
  getChunksIn,
  getHeadBottom,
  getHeadHeight,
  getLineHeight,
  getPinned,
  getRowAt,
  getRowIndex,
  getRowsIn,
  getTopRow,
  HALF,
}
