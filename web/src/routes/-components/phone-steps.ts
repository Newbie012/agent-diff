import * as v from 'valibot'

import { newId } from '@/lib/new-id'

import { getPhoneView, goPhoneBack } from './review-state'
import type { PhoneView, ReviewState } from './review-state'
import type { PhoneStep as Step, PhoneSteps } from './use-review-model'

type Entry = NonNullable<PhoneSteps['entry']>

const stepSchema = v.object({
  view: v.picklist(['files', 'diff', 'panel']),
  dialog: v.nullable(v.picklist(['base', 'search', 'keys', 'settings', 'more', 'layers'])),
})

/** A history entry's step, and the step back is to. */
const entrySchema = v.object({
  step: stepSchema,
  behind: v.nullable(stepSchema),
})

/** The router's own fields on a history entry, kept on every entry the review writes. */
const routerSchema = v.looseObject({
  __TSR_index: v.optional(v.number(), 0),
  adiffStep: v.optional(v.unknown()),
})

const getStep = (state: ReviewState): Step => ({ view: getPhoneView(state), dialog: state.dialog })

const isSameStep = (one: Step | null, other: Step) =>
  one !== null && one.view === other.view && one.dialog === other.dialog

const SHOWN: Record<PhoneView, (state: ReviewState) => ReviewState> = {
  files: (state) => ({ ...state, isPanelOpen: false, focus: 'tree', anchor: null }),
  diff: (state) => ({ ...state, isPanelOpen: false, focus: 'diff' }),
  panel: (state) => ({ ...state, isPanelOpen: true }),
}

const showStep = (state: ReviewState, step: Step): ReviewState => ({
  ...SHOWN[step.view](state),
  dialog: step.dialog,
})

const readRouter = (state: unknown) => {
  const read = v.safeParse(routerSchema, state)

  return read.success ? read.output : { __TSR_index: 0, adiffStep: undefined }
}

/** The step a history entry names, if the review wrote it. */
const readEntry = (state: unknown): Entry | null => {
  const read = v.safeParse(entrySchema, readRouter(state).adiffStep)

  return read.success ? read.output : null
}

/** The entry history shows now. The server has no history, and draws the review's first step. */
const readShownEntry = () => ('history' in globalThis ? readEntry(globalThis.history.state) : null)

/** The step history holds behind the shown one, when the entry still names the step shown. */
const getBehind = (state: ReviewState, entry: Entry | null) =>
  entry !== null && isSameStep(entry.step, getStep(state)) ? entry.behind : null

/** Back with nothing in history behind: a sheet closes, and a screen goes to the one under it. */
const getStepDown = (state: ReviewState): Step =>
  state.dialog === null ? getStep(goPhoneBack(state)) : { ...getStep(state), dialog: null }

/** Where back goes: to the step history holds behind this one, else to the screen under it. */
const getBackStep = (state: ReviewState, entry: Entry | null): Step =>
  getBehind(state, entry) ?? getStepDown(state)

/** Whether a step goes back: to what history holds behind, or to the screen under this one. */
const isStepBack = (from: ReviewState, to: ReviewState, entry: Entry | null) =>
  isSameStep(getBackStep(from, entry), getStep(to)) || isSameStep(getStepDown(from), getStep(to))

const replaceEntry = (entry: Entry) => {
  const router = readRouter(globalThis.history.state)

  globalThis.history.replaceState({ ...router, adiffStep: entry }, '')

  return entry
}

/** A new entry gets its own key and the router's next index, as the router's own entries do. */
const pushEntry = (entry: Entry) => {
  const { __TSR_index: index, ...router } = readRouter(globalThis.history.state)
  const key = newId()

  globalThis.history.pushState(
    { ...router, key, __TSR_key: key, __TSR_index: index + 1, adiffStep: entry },
    '',
  )

  return entry
}

/** Whether a step takes the shown entry's place rather than adding one after it. */
const isInPlace = (from: ReviewState, behind: Step | null, next: Step) =>
  from.dialog !== null || (behind === null && isSameStep(getStepDown(from), next))

/**
 * Moves history to the step a phone's reader took, from the one the task started at, and returns
 * the entry shown after it, or null while history goes back. The step history holds behind is
 * taken by going back, so forward redoes it. A sheet's entry gives way to where the sheet led, so
 * back never reopens a sheet that was used. Back with nothing behind in history takes the entry's
 * place, so the next back leaves the review. Any other step is a new entry.
 */
const takeStep = (from: ReviewState, to: ReviewState): Entry | null => {
  const [shown, next] = [getStep(from), getStep(to)]
  const behind = getBehind(from, readShownEntry())

  if (isSameStep(behind, next) && !isSameStep(shown, next)) {
    globalThis.history.back()

    return null
  }

  if (isSameStep(shown, next) || isInPlace(from, behind, next)) {
    return replaceEntry({ step: next, behind })
  }

  replaceEntry({ step: shown, behind })

  return pushEntry({ step: next, behind: shown })
}

export {
  getBackStep,
  getStep,
  isSameStep,
  isStepBack,
  readEntry,
  readShownEntry,
  showStep,
  takeStep,
}
