import { Effect } from "effect"
import type { Work } from "./needs.ts"
import { atFile, reduce, withNotice, withRangeRead, withSent, withVouched } from "./reduce.ts"
import type { Terminal } from "./terminal.ts"
import { isReviewed, layersHolding, nextUnreviewed, partHere, readIn } from "./files.ts"
import { threadsInLayer, threadsOpenOn, withAsking } from "./notes.ts"
import {
  onLayers,
  rangedLayer,
  selectedBranch,
  selectedPatch,
  type StagedComment,
  type TuiState,
} from "./state.ts"
import { counted } from "./words.ts"
import { layerDone, ticketDone } from "./layerview.ts"
import { addressOf, lastSublayer, nextLayerSaid, ticketOf } from "./tickets.ts"
import { Layers, Thread, Vouch, type VouchReport } from "../review/index.ts"
import { readingOf, worktreeOf } from "./reading.ts"
import { loadSent } from "./reading.ts"

const alongFrom = (state: TuiState): TuiState => {
  const along = nextUnreviewed(state, state.patchIndex)
  return along === undefined ? withNotice(state, "every file reviewed") : atFile(state, along)
}

const markedIs = (path: string, settled: number): string =>
  settled === 0
    ? `marked ${path}`
    : `marked ${path} and settled ${counted(settled, "thread")}`

export const vouch = (app: Terminal, advance: boolean): Work => {
  return Effect.gen(function* () {
    const patch = selectedPatch(app.state)
    const branch = selectedBranch(app.state)
    if (patch === undefined || branch === undefined) return
    if (advance && readHere(app)) {
      app.commit(alongFrom(app.state))
      return
    }
    const open = readHere(app) ? [] : threadsToAsk(app)
    const threads = open.flatMap((entry) => (entry.id === undefined ? [] : [entry.id]))
    if (threads.length === 0) {
      yield* marking(app, { path: patch.path, advance, settled: 0, named: patch.path })
      return
    }
    const layer = layerAsked(app, threads.length)
    app.commit(withAsking(app.measured(), { path: patch.path, layer, threads, advance }))
  })
}

export const layerAsked = (app: Terminal, asked: number): string | undefined => {
  if (partHereNow(app) === undefined) return undefined
  const inside = threadsInLayer(app.state, app.state.patchIndex, app.state.layerIndex).length
  if (inside !== asked) return undefined
  return app.state.layers[app.state.layerIndex]?.title
}

export const threadsToAsk = (app: Terminal): ReadonlyArray<StagedComment> => {
  const layered = partHereNow(app) === undefined ? undefined : app.state.layerIndex
  return threadsOpenOn(app.state, app.state.patchIndex, layered)
}

export const tookTheAnswer = (app: Terminal): Work => {
  return Effect.gen(function* () {
    const asking = app.state.asking
    const branch = selectedBranch(app.state)
    if (asking === undefined || branch === undefined) return
    const settles = app.state.askIndex === 0
    const named = asking.layer ?? asking.path
    if (settles) yield* settleThese(app, branch.branch, asking.threads)
    app.commit(reduce(app.measured(), "back"))
    yield* marking(app, { path: asking.path, advance: asking.advance, settled: settles ? asking.threads.length : 0, named })
  })
}

export const settleThese = (app: Terminal, branch: string, ids: ReadonlyArray<string>): Work => {
  return Effect.gen(function* () {
    const worktree = yield* worktreeOf(app, branch)
    const at = new Date().toISOString()
    for (const id of ids) yield* Thread.settle(worktree, id, at)
    const sent = yield* loadSent(app, branch)
    app.commit(withSent(app.state, sent))
  })
}

type Marking = {
  readonly path: string
  readonly advance: boolean
  readonly settled: number
  readonly named: string
}

export const marking = (app: Terminal, asked: Marking): Work => {
  return Effect.gen(function* () {
    const branch = selectedBranch(app.state)
    if (branch === undefined) return
    const report = yield* vouching(app, branch.branch, asked.path)
    const next = withVouched(app.state, report.vouched, report.parts)
    const finished = finishedSaid(app.state, next)
    if (!asked.advance) {
      app.commit(withNotice(next, `${markedSaid(app, report, asked)}${finished}`))
      return
    }
    movedOn(app, next, { ...asked, finished })
  })
}

const markedNow = (app: Terminal, report: VouchReport, asked: Marking): boolean => {
  if (rangedLayer(app.state) !== undefined) return readIn(app.state, app.state.layerIndex, app.state.patchIndex)
  const part = partHereNow(app)
  return part === undefined ? report.vouched.includes(asked.path) : report.parts.includes(part)
}

export const markedSaid = (app: Terminal, report: VouchReport, asked: Marking): string => {
  const marked = markedNow(app, report, asked)
  return marked ? markedIs(asked.named, asked.settled) : `unmarked ${asked.named}`
}

const finishedSaid = (before: TuiState, after: TuiState): string => {
  const at = after.layerIndex
  if (!onLayers(after) || layerDone(before, at) || !layerDone(after, at)) return ""
  if (after.layers[at]?.unclaimed === true) return ""
  const ticket = ticketOf(after, at)
  if (ticket !== undefined && ticketDone(after, ticket)) {
    return ` · Layer ${ticket.address} read${nextLayerSaid(after, lastSublayer(ticket) + 1)}`
  }
  return ` · Layer ${addressOf(after, at)} read${nextLayerSaid(after, at + 1)}`
}

type Moved = {
  readonly named: string
  readonly settled: number
  readonly finished: string
}

const movedOn = (app: Terminal, next: TuiState, moved: Moved): void => {
  const said = markedIs(moved.named, moved.settled)
  const target = nextUnreviewed(next, next.patchIndex)
  if (target === undefined) {
    const done = moved.settled === 0 ? "every file reviewed" : `${said}, and every file reviewed`
    app.commit(withNotice(next, done))
    return
  }
  app.commit(withNotice(atFile(next, target), `${said}${moved.finished}`))
}

export const readHere = (app: Terminal): boolean => {
  return onLayers(app.state)
    ? readIn(app.state, app.state.layerIndex, app.state.patchIndex)
    : isReviewed(app.state, app.state.patchIndex)
}

export const partHereNow = (app: Terminal): string | undefined => {
  if (!onLayers(app.state) || layersHolding(app.state, app.state.patchIndex) < 2) {
    return undefined
  }
  return partHere(app.state, app.state.layerIndex, app.state.patchIndex)
}

export const vouching = (app: Terminal, branch: string, file: string): Work<VouchReport> =>
  Effect.gen(function* () {
    const reading = yield* readingOf(app, branch)
    const ranged = rangedLayer(app.state)
    if (ranged !== undefined) {
      const report = yield* Layers.vouchAt(reading, file, ranged.address)
      app.commit(withRangeRead(app.state, yield* Layers.readInRanges(reading, app.state.layers)))
      return report
    }
    const part = partHereNow(app)
    return part === undefined
      ? yield* Vouch.toggle(reading, file)
      : yield* Layers.vouchPart(reading, file, part)
  })
