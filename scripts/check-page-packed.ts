#!/usr/bin/env node
// Refuses to pack adiff without the built page beside it, since `adiff web` starts dist/web.
import { existsSync } from "node:fs"

const NEEDED = ["dist/web/server/index.mjs", "dist/web/public"]

const missing = NEEDED.filter((path) => !existsSync(path))

if (missing.length > 0) {
  console.log(`check-page-packed: ${missing.join(" and ")} missing. Run \`pnpm build:web && pnpm build\`.`)
  process.exit(1)
}

console.log("check-page-packed: the built page is in dist/web")
