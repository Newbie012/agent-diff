import { ChevronDown, Code } from 'lucide-react'

import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { EDITOR_NAMES } from '@/lib/editor-link'
import {
  EDITORS,
  setReviewPrefs,
  toggleNoted,
  toggleOthersShown,
  toggleReadDimmed,
  toggleSinceShown,
  toggleScoped,
} from '@/lib/review-prefs-store'
import { GROUP_NOTES, SETTINGS } from '@/lib/settings-catalog'
import type { SettingEntry, SettingGroup } from '@/lib/settings-catalog'

import type { ReviewState } from './review-state'
import { SettingCard, SettingRow, SettingSwitch } from './settings-parts'

interface ReviewInput {
  state: ReviewState
  setState: (next: ReviewState) => void
}

const EditorSelect = () => {
  const { editor } = useReviewPrefs()

  return (
    <label className='relative inline-flex h-7.5 min-w-40 shrink-0 items-center rounded-md border border-border bg-background text-xs text-foreground focus-within:ring-2 focus-within:ring-ring'>
      <Code aria-hidden className='pointer-events-none absolute inset-s-2.5 size-3.5 text-subtle' />
      <select
        aria-label='Open lines in'
        className='size-full cursor-pointer appearance-none bg-transparent ps-8 pe-8 outline-none'
        onChange={(event) => {
          const picked = EDITORS.find((name) => name === event.currentTarget.value)

          if (picked !== undefined) {
            setReviewPrefs({ editor: picked })
          }
        }}
        value={editor}
      >
        {EDITORS.map((name) => (
          <option key={name} value={name}>
            {EDITOR_NAMES[name]}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className='pointer-events-none absolute inset-e-2 size-3.5 text-subtle'
      />
    </label>
  )
}

/** The control a setting draws, wired to where the review keeps it. */
const SettingControl = ({ entry, input }: { entry: SettingEntry; input: ReviewInput }) => {
  const prefs = useReviewPrefs()
  const { state, setState } = input

  const switches = {
    wrap: [
      state.isWrapped,
      () => {
        setState({ ...state, isWrapped: !state.isWrapped })
      },
    ],
    scope: [prefs.isScoped, toggleScoped],
    readDimmed: [prefs.isReadDimmed, toggleReadDimmed],
    sinceShown: [prefs.sinceMode !== 'full', toggleSinceShown],
    notes: [prefs.isNoted, toggleNoted],
    others: [prefs.isOthersShown, toggleOthersShown],
    hideRead: [
      state.isHidingReviewed,
      () => {
        setState({ ...state, isHidingReviewed: !state.isHidingReviewed })
      },
    ],
  } as const

  if (entry.id === 'editor') {
    return <EditorSelect />
  }

  const [isOn, onToggle] = switches[entry.id]

  return <SettingSwitch isOn={isOn} label={entry.title} onToggle={onToggle} />
}

const SettingLine = ({ entry, input }: { entry: SettingEntry; input: ReviewInput }) => (
  <SettingRow note={entry.note} shortcut={entry.key} title={entry.title}>
    <SettingControl entry={entry} input={input} />
  </SettingRow>
)

const GROUPS: readonly SettingGroup[] = ['Diff', 'Layers', 'Files']

/** The review's settings, in their groups. */
const ReviewSettings = (input: ReviewInput) => (
  <>
    {GROUPS.map((group) => (
      <SettingCard aside={GROUP_NOTES[group]} key={group} title={group}>
        {SETTINGS.filter((entry) => entry.group === group).map((entry) => (
          <SettingLine entry={entry} input={input} key={entry.id} />
        ))}
      </SettingCard>
    ))}
  </>
)

export { ReviewSettings, SettingLine }
export type { ReviewInput }
