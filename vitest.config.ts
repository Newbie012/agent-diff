import { defineConfig } from "vitest/config"
import BalancedShards from "./scripts/balanced-shards.ts"

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    reporters: ["dot"],
    globals: false,
    pool: "forks",
    testTimeout: 20_000,
    hookTimeout: 20_000,
    sequence: { sequencer: BalancedShards },
  },
})
