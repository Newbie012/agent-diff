import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"

type Report = {
  readonly testResults: ReadonlyArray<{ readonly name: string; readonly startTime: number; readonly endTime: number }>
}

const ROOT = new URL("..", import.meta.url).pathname
const OUT = new URL("./test-timings.json", import.meta.url)

const reportsIn = (folder: string): ReadonlyArray<string> =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".json"))
    .map((name) => join(folder, name))

const secondsIn = (file: string): ReadonlyArray<readonly [string, number]> => {
  const report = JSON.parse(readFileSync(file, "utf8")) as Report
  return report.testResults.map((one) => {
    const path = one.name.includes("/src/") ? `src/${one.name.split("/src/").slice(1).join("/src/")}` : relative(ROOT, one.name)
    return [path, Math.round((one.endTime - one.startTime) / 100) / 10] as const
  })
}

const folder = process.argv[2]
if (folder === undefined) {
  process.stderr.write("usage: pnpm test-timings <folder of vitest json reports>\n")
  process.exit(1)
}
const timings = Object.fromEntries(reportsIn(folder).flatMap(secondsIn).toSorted(([one], [two]) => (one < two ? -1 : 1)))
writeFileSync(OUT, `${JSON.stringify(timings, undefined, 2)}\n`)
process.stdout.write(`${Object.keys(timings).length} test files timed into scripts/test-timings.json\n`)
