import { Effect } from "effect"
import type { Patch } from "../domain/patch/index.ts"
import { Diff, type ReportedLayer } from "../review/index.ts"
import type { Worktree } from "../service/git/index.ts"
import type { Work } from "./needs.ts"
import { inLayerOrder, isRanged } from "./stack.ts"

const AT_ONCE = 4

const ownDiff = (worktree: Worktree, context: number) => (layer: ReportedLayer): Work<ReadonlyArray<Patch>> =>
  layer.at === undefined || layer.from === undefined
    ? Effect.succeed([] as ReadonlyArray<Patch>)
    : Effect.map(Diff.across(worktree, { from: layer.from, at: layer.at }, context), (patches) =>
        inLayerOrder(layer, layer.sliced === true ? patches.filter((patch) => layer.files.includes(patch.path)) : patches),
      )

export const readStack = (
  worktree: Worktree,
  layers: ReadonlyArray<ReportedLayer>,
  context: number,
): Work<ReadonlyArray<ReadonlyArray<Patch>>> =>
  layers.some(isRanged)
    ? Effect.forEach(layers, ownDiff(worktree, context), { concurrency: AT_ONCE })
    : Effect.succeed([])
