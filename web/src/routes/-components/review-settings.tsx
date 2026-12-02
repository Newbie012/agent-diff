import { useRef, useState } from 'react'

import { DialogTitle } from '@/components/ui/dialog'
import { restoreReviewPrefs } from '@/lib/review-prefs-store'
import { isSettingFound, SETTINGS } from '@/lib/settings-catalog'
import { setTheme } from '@/lib/theme'

import { AppearanceSettings } from './settings-appearance'
import { SECTION_NAMES, SettingsHeader, SettingsNav } from './settings-frame'
import type { Section } from './settings-frame'
import { getFoundKeys, KeyCard, KeysSettings } from './settings-keys'
import { SettingCard } from './settings-parts'
import { ReviewSettings, SettingLine } from './settings-review'
import type { ReviewInput } from './settings-review'

/** What the search found among the settings and the keys, each setting with its working control. */
const Found = ({ query, input }: { query: string; input: ReviewInput }) => {
  const settings = SETTINGS.filter((entry) => isSettingFound(entry, query))
  const keys = getFoundKeys(query)

  return (
    <>
      <p className='m-0 text-xs text-muted-foreground'>
        {settings.length + keys.length === 0
          ? `Nothing matches “${query}”.`
          : `${String(settings.length)} ${settings.length === 1 ? 'setting' : 'settings'} and ${String(keys.length)} ${keys.length === 1 ? 'key' : 'keys'} match “${query}”`}
      </p>
      {settings.length === 0 ? null : (
        <SettingCard title='Settings'>
          {settings.map((entry) => (
            <SettingLine entry={entry} input={input} key={entry.id} />
          ))}
        </SettingCard>
      )}
      {keys.length === 0 ? null : <KeyCard rows={keys} state={input.state} title='Keys' />}
    </>
  )
}

const SectionBody = ({ section, input }: { section: Section; input: ReviewInput }) => {
  if (section === 'appearance') {
    return <AppearanceSettings />
  }

  return section === 'keys' ? <KeysSettings state={input.state} /> : <ReviewSettings {...input} />
}

/**
 * The review's settings and its keys in one sheet: a sidebar of sections with a search over both,
 * `,` opening it on the settings and `?` on the keys.
 */
const SettingsSheet = ({ initial, input }: { initial: Section; input: ReviewInput }) => {
  const [section, setSection] = useState<Section>(initial)
  const [query, setQuery] = useState('')
  const field = useRef<HTMLInputElement | null>(null)
  const isFinding = query.trim() !== ''

  const restore = () => {
    restoreReviewPrefs()
    setTheme('warm')
    input.setState({ ...input.state, isWrapped: false, isHidingReviewed: false })
  }

  return (
    <div className='flex min-h-0 flex-1 max-md:flex-col' data-slot='dialog-body'>
      <DialogTitle>Settings</DialogTitle>
      <SettingsNav
        current={isFinding ? null : section}
        field={field}
        onPick={setSection}
        onQuery={setQuery}
        query={query}
      />
      <div className='flex min-w-0 flex-1 flex-col'>
        <SettingsHeader
          crumb={isFinding ? 'Search' : SECTION_NAMES[section]}
          onRestore={isFinding || section === 'keys' ? null : restore}
        />
        <div className='flex min-h-0 flex-1 flex-col gap-6 overflow-auto overscroll-contain px-9 py-5.5 max-md:px-4'>
          {isFinding ? (
            <Found input={input} query={query} />
          ) : (
            <SectionBody input={input} section={section} />
          )}
        </div>
      </div>
    </div>
  )
}

export { SettingsSheet }
