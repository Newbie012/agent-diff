import { readFileSync } from "node:fs"
import { relative } from "node:path"
import { BaseSequencer, type TestSpecification } from "vitest/node"

const TIMINGS = new URL("./test-timings.json", import.meta.url)

type Weighed = { readonly spec: TestSpecification; readonly path: string; readonly seconds: number }

const readTimings = (): Readonly<Record<string, number>> => {
  try {
    return JSON.parse(readFileSync(TIMINGS, "utf8")) as Record<string, number>
  } catch {
    return {}
  }
}

const middleOf = (seconds: ReadonlyArray<number>): number => {
  const sorted = seconds.toSorted((one, two) => one - two)
  return sorted[Math.floor(sorted.length / 2)] ?? 1
}

const heaviestFirst = (one: Weighed, two: Weighed): number =>
  two.seconds - one.seconds || (one.path < two.path ? -1 : 1)

const lightest = (loads: ReadonlyArray<number>): number => loads.indexOf(Math.min(...loads))

export default class BalancedShards extends BaseSequencer {
  private weighed(files: ReadonlyArray<TestSpecification>): ReadonlyArray<Weighed> {
    const timings = readTimings()
    const unknown = middleOf(Object.values(timings))
    const root = this.ctx.config.root
    return files
      .map((spec) => {
        const path = relative(root, spec.moduleId)
        return { spec, path, seconds: timings[path] ?? unknown }
      })
      .toSorted(heaviestFirst)
  }

  override async shard(files: Array<TestSpecification>): Promise<Array<TestSpecification>> {
    const { index, count } = this.ctx.config.shard ?? { index: 1, count: 1 }
    const loads = Array.from({ length: count }, () => 0)
    const mine: Array<TestSpecification> = []
    for (const one of this.weighed(files)) {
      const at = lightest(loads)
      loads[at] = (loads[at] ?? 0) + one.seconds
      if (at === index - 1) mine.push(one.spec)
    }
    return mine
  }

  override async sort(files: Array<TestSpecification>): Promise<Array<TestSpecification>> {
    return this.weighed(files).map((one) => one.spec)
  }
}
