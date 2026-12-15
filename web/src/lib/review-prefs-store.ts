import * as v from 'valibot'

const PREFS_KEY = 'adiff-review-prefs'

const EDITORS = ['vscode', 'cursor', 'windsurf', 'zed', 'idea'] as const

const SINCE_MODES = ['since', 'full'] as const

/** The code's size in px: the slider's ends, and where it starts. */
const CODE_SIZES = { min: 10, max: 20, start: 14 } as const

const prefsSchema = v.object({
  isScoped: v.optional(v.boolean(), true),
  editor: v.optional(v.picklist(EDITORS), 'vscode'),
  /** The code's size in px, set by the slider in the phone's sheet. */
  codeSize: v.optional(
    v.fallback(
      v.pipe(v.number(), v.minValue(CODE_SIZES.min), v.maxValue(CODE_SIZES.max)),
      CODE_SIZES.start,
    ),
    CODE_SIZES.start,
  ),
  /** Layer notes over the diff: a layer's intro on its first file, each file's own note. */
  isNoted: v.optional(v.boolean(), true),
  /** Every other layer's lines in place, quiet, rather than folded. */
  isOthersShown: v.optional(v.boolean(), false),
  /** In a stack, the blocks already read drawn at lower opacity; off, the diff reads as on a forge. */
  isReadDimmed: v.optional(v.boolean(), true),
  /**
   * What a file changed since review opens on, as the reader last picked it with the switch or
   * `r`; null until then, when a stack's partly read file opens full and every other on the change.
   */
  sinceMode: v.optional(v.nullable(v.picklist(SINCE_MODES)), null),
  /** The layer intros the reader folded with Got it, by branch and title, newest last. */
  introsFolded: v.optional(v.array(v.string()), []),
})

type ReviewPrefs = v.InferOutput<typeof prefsSchema>
type Editor = ReviewPrefs['editor']
type SinceMode = (typeof SINCE_MODES)[number]

const DEFAULT_PREFS: ReviewPrefs = {
  isScoped: true,
  editor: 'vscode',
  codeSize: CODE_SIZES.start,
  isNoted: true,
  isOthersShown: false,
  isReadDimmed: true,
  sinceMode: null,
  introsFolded: [],
}

/** Folded intros kept: enough for every layer of the branches a reader moves between. */
const INTROS_KEPT = 200

const listeners = new Set<() => void>()
let cache: ReviewPrefs | null = null

const readStored = () => {
  try {
    const parsed = v.safeParse(prefsSchema, JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}'))

    return parsed.success ? parsed.output : DEFAULT_PREFS
  } catch {
    return DEFAULT_PREFS
  }
}

const getReviewPrefs = () => {
  cache ??= readStored()

  return cache
}

const setReviewPrefs = (change: Partial<ReviewPrefs>) => {
  cache = { ...getReviewPrefs(), ...change }

  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(cache))
  } catch {
    cache = { ...cache }
  }

  listeners.forEach((listener) => {
    listener()
  })
}

const toggleScoped = () => {
  setReviewPrefs({ isScoped: !getReviewPrefs().isScoped })
}

const toggleNoted = () => {
  setReviewPrefs({ isNoted: !getReviewPrefs().isNoted })
}

const toggleOthersShown = () => {
  setReviewPrefs({ isOthersShown: !getReviewPrefs().isOthersShown })
}

const toggleReadDimmed = () => {
  setReviewPrefs({ isReadDimmed: !getReviewPrefs().isReadDimmed })
}

/** Changed files open on the change since review, or on their full diff, from now on. */
const setSinceMode = (sinceMode: SinceMode) => {
  setReviewPrefs({ sinceMode })
}

const toggleSinceShown = () => {
  setSinceMode(getReviewPrefs().sinceMode === 'full' ? 'since' : 'full')
}

/** Review defaults leave Appearance and folded layer intros alone. */
const restoreReviewPrefs = () => {
  const { codeSize, introsFolded } = getReviewPrefs()

  setReviewPrefs({ ...DEFAULT_PREFS, codeSize, introsFolded })
}

/** Folds a layer's intro to one line, or opens it again. */
const setIntroFolded = (key: string, isFolded: boolean) => {
  const rest = getReviewPrefs().introsFolded.filter((one) => one !== key)

  setReviewPrefs({ introsFolded: isFolded ? [...rest, key].slice(-INTROS_KEPT) : rest })
}

const subscribeReviewPrefs = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

const getServerReviewPrefs = () => DEFAULT_PREFS

export {
  CODE_SIZES,
  EDITORS,
  getReviewPrefs,
  getServerReviewPrefs,
  PREFS_KEY,
  restoreReviewPrefs,
  setIntroFolded,
  setReviewPrefs,
  setSinceMode,
  subscribeReviewPrefs,
  toggleNoted,
  toggleOthersShown,
  toggleReadDimmed,
  toggleScoped,
  toggleSinceShown,
}

export type { Editor, ReviewPrefs, SinceMode }
