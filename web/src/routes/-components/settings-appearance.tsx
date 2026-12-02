import { Check } from 'lucide-react'

import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { setTheme, THEME_NAMES, THEMES, useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

import { CodeSizeSlider } from './code-size'
import { SettingCard, SettingRow } from './settings-parts'

/** A small sketch of the review page, drawn in a theme's own tokens by `data-theme` on its root. */
const ThemeSketch = () => (
  <span aria-hidden className='flex h-24 border-b border-border bg-wash'>
    <span className='flex w-1/4 flex-col gap-1.5 px-2 py-2.5'>
      <span className='h-1.25 w-4/5 rounded-full bg-border' />
      <span className='h-1.25 w-3/5 rounded-full bg-border' />
      <span className='h-1.25 w-3/4 rounded-full bg-border' />
      <span className='h-1.25 w-1/2 rounded-full bg-border' />
    </span>
    <span className='me-2 mt-2 flex flex-1 flex-col rounded-t-md border border-b-0 border-border bg-background px-2 py-2.5'>
      <span className='-mx-2 mb-1 h-2.25 bg-line-del' />
      <span className='-mx-2 mb-2 h-2.25 bg-line-add' />
      <span className='mb-1.25 h-1.5 w-3/4 rounded-full bg-muted-foreground/55' />
      <span className='h-1.5 w-1/2 rounded-full bg-muted-foreground/30' />
    </span>
  </span>
)

const ThemeCards = () => {
  const theme = useTheme()

  return (
    <div className='grid grid-cols-3 gap-3 p-3.5 max-md:grid-cols-1'>
      {THEMES.map((name) => (
        <button
          aria-pressed={theme === name}
          className={cn(
            'flex press flex-col overflow-hidden rounded-lg border border-border bg-background text-start outline-none focus-visible:ring-2 focus-visible:ring-ring',
            theme === name && 'ring-2 ring-ring',
          )}
          data-theme={name}
          data-theme-choice={name}
          key={name}
          onClick={() => {
            setTheme(name)
          }}
          type='button'
        >
          <ThemeSketch />
          <span className='flex items-center justify-between px-2.5 py-2 text-ui text-foreground'>
            {THEME_NAMES[name]}
            {theme === name ? (
              <span className='grid size-4 place-items-center rounded-full bg-foreground text-background'>
                <Check aria-hidden className='size-3' strokeWidth={3} />
              </span>
            ) : null}
          </span>
        </button>
      ))}
    </div>
  )
}

/** The page's look, kept in this browser: its theme and the code's size. */
const AppearanceSettings = () => {
  const { codeSize } = useReviewPrefs()

  return (
    <>
      <SettingCard aside='kept in this browser' title='Theme'>
        <ThemeCards />
      </SettingCard>
      <SettingCard aside='kept in this browser' title='Code'>
        <SettingRow
          note='The diff and the scope pinned above it.'
          shortcut={null}
          title='Code size'
        >
          <span className='flex w-60 shrink-0 items-center gap-2.5 text-xs text-subtle'>
            10
            <CodeSizeSlider id='code-size-settings' />
            20
            <span className='w-10 text-end text-foreground tabular-nums'>{`${String(codeSize)} px`}</span>
          </span>
        </SettingRow>
      </SettingCard>
    </>
  )
}

export { AppearanceSettings }
