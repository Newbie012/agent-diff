import { getTreeSitterClient, pathToFiletype } from "@opentui/core"
import { Effect } from "effect"
import type { Side } from "../domain/patch/index.ts"
import type { Action } from "./command.ts"
import { GAP_CHUNK, gapAtRow, shownOf } from "./gaps.ts"
import type { Work } from "./needs.ts"
import {
  gapOpened,
  gapShown,
  reduce,
  withContext,
  withFull,
  withRemarks,
  withSource,
} from "./reduce.ts"
import type { Screen } from "./render.ts"
import type { Terminal } from "./terminal.ts"
import { rowAtSourceLine, sourceLineAt } from "./cursor.ts"
import { layerContext } from "./layerview.ts"
import { WHOLE_FILE } from "./layout.ts"
import { rangedLayer, selectedBranch, selectedPatch, type TuiState } from "./state.ts"
import { Diff, Remark } from "../review/index.ts"
import type { Worktree } from "../service/git/index.ts"
import { worktreeOf } from "./reading.ts"
import { readStack } from "./ranges.ts"

const lonelyGaps = (state: TuiState): ReadonlyArray<{ index: number; hidden: number }> =>
  (shownOf(state)?.gaps ?? []).filter((gap) => gap.hidden === 1)

const spotOf = (state: TuiState): string =>
  `${rangedLayer(state)?.address ?? ""}:${selectedPatch(state)?.path ?? ""}`

const newSide = (state: TuiState, worktree: Worktree, path: string): Work<ReadonlyArray<string>> => {
  const ranged = rangedLayer(state)
  return ranged?.at === undefined ? Diff.source(worktree, path) : Diff.linesAt(worktree, ranged.at, path)
}

const oldSide = (state: TuiState, worktree: Worktree, path: string): Work<ReadonlyArray<string>> => {
  const ranged = rangedLayer(state)
  return ranged?.from === undefined ? Diff.before(worktree, path) : Diff.linesAt(worktree, ranged.from, path)
}

export const loadSource = (app: Terminal): Work => {
  return Effect.gen(function* () {
    const branch = selectedBranch(app.state)
    const patch = selectedPatch(app.state)
    if (branch === undefined || patch === undefined) return
    const asked = patch.path
    const spot = spotOf(app.state)
    const worktree = yield* worktreeOf(app, branch.branch)
    const source = yield* newSide(app.state, worktree, asked)
    if (spotOf(app.state) !== spot) return
    app.commit(withSource(app.state, source))
    const before = yield* oldSide(app.state, worktree, asked)
    if (spotOf(app.state) !== spot) return
    yield* app.aside(app.lighting, lightUp(app.screen, asked, source, before))
    yield* openTinyGaps(app)
  })
}

export const turnedTo = (app: Terminal): Work => {
  return Effect.gen(function* () {
    app.commit(withSource(app.state, []))
    yield* app.aside(app.sourcing, loadSource(app))
  })
}

const light = (
  screen: Screen,
  path: string,
  side: Side,
  lines: ReadonlyArray<string>,
): Effect.Effect<void> =>
  Effect.gen(function* () {
    const filetype = pathToFiletype(path) ?? "text"
    if (filetype === "text" || lines.length === 0) return
    const answer = yield* Effect.promise(() =>
      getTreeSitterClient().highlightOnce(lines.join("\n"), filetype),
    )
    if (answer.highlights !== undefined) screen.lit(path, side, lines, answer.highlights)
  })

const lightUp = (
  screen: Screen,
  path: string,
  source: ReadonlyArray<string>,
  before: ReadonlyArray<string>,
): Effect.Effect<void> =>
  Effect.gen(function* () {
    yield* light(screen, path, "new", source)
    if (before.length > 0) yield* light(screen, path, "old", before)
  })

export const openTinyGaps = (app: Terminal): Work => {
  return Effect.gen(function* () {
    if (lonelyGaps(app.state).length === 0) return
    yield* loadFull(app)
    const alone = lonelyGaps(app.state)
    if (alone.length === 0) return
    app.commit(alone.reduce((held, gap) => gapShown(held, gap.index, gap.hidden), app.state))
  })
}

export const loadFull = (app: Terminal): Work => {
  return Effect.gen(function* () {
    const branch = selectedBranch(app.state)
    const patch = selectedPatch(app.state)
    if (branch === undefined || patch === undefined) return
    if (app.state.full.some((one) => one.path === patch.path && one.blob === patch.blob)) return
    const worktree = yield* worktreeOf(app, branch.branch)
    const ranged = rangedLayer(app.state)
    const full =
      ranged?.at === undefined || ranged.from === undefined
        ? yield* Diff.list(worktree, WHOLE_FILE, patch.path)
        : yield* Diff.across(worktree, { from: ranged.from, at: ranged.at }, WHOLE_FILE, patch.path)
    app.commit(withFull(app.state, [...app.state.full, ...full]))
  })
}

export const expand = (app: Terminal, delta: number): Work => {
  return widen(app, layerContext(app.state.context, delta))
}

export const widen = (app: Terminal, next: number): Work => {
  return Effect.gen(function* () {
    const branch = selectedBranch(app.state)
    if (branch === undefined || next === app.state.context) return
    const line = sourceLineAt(app.state, app.state.cursor)
    const worktree = yield* worktreeOf(app, branch.branch)
    const patches = yield* Diff.list(worktree, next)
    const stack = app.state.stack.length === 0 ? [] : yield* readStack(worktree, app.state.layers, next)
    const widened = withContext(app.state, next, { branch: patches, stack }, 0)
    const patch = selectedPatch(widened)
    const cursor = patch === undefined || line === undefined ? 0 : rowAtSourceLine(patch, line)
    const held = app.reading
    const remarks =
      held === undefined
        ? app.state.remarks
        : yield* Remark.against(held.worktree, patches)
    app.commit(withRemarks(withContext(app.state, next, { branch: patches, stack }, cursor), remarks))
  })
}

export const unfold = (app: Terminal, delta: number): Work => {
  return Effect.gen(function* () {
    const gap =
      app.state.focus === "diff" ? gapAtRow(app.state, app.state.cursor) : undefined
    const action: Action = delta > 0 ? "tree.expand" : "tree.collapse"
    if (gap === undefined) {
      app.commit(reduce(app.measured(), action))
      return
    }
    if (delta > 0) yield* loadFull(app)
    app.commit(gapOpened(app.measured(), gap.index, delta * GAP_CHUNK))
  })
}
