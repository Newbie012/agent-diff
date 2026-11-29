import { existsSync } from "node:fs"
import { cp, rm } from "node:fs/promises"
import { defineConfig } from "rolldown"

const grammarsCopied = {
  name: "grammars-copied",
  async writeBundle() {
    const copied = { recursive: true, filter: (path: string) => !path.endsWith(".ts") }
    await cp("src/tui/grammars", "dist/grammars", copied)
    await cp("src/service/syntax/grammars", "dist/grammars", copied)
  },
}

const pageCopied = {
  name: "page-copied",
  async writeBundle() {
    await rm("dist/web", { recursive: true, force: true })
    if (!existsSync("web/.output/server/index.mjs")) return
    await cp("web/.output", "dist/web", { recursive: true })
  },
}

export default defineConfig({
  input: "src/main.ts",
  platform: "node",
  external: ["@opentui/core", "web-tree-sitter", /\.(wasm|scm|md)$/],
  transform: { target: "node22" },
  plugins: [grammarsCopied, pageCopied],
  output: {
    file: "dist/main.js",
    format: "esm",
    codeSplitting: false,
    sourcemap: false,
  },
})
