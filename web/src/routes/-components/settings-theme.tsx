import type { ReactNode } from 'react'

import { restoreAppearance, showPalette, useAppearance } from '@/lib/appearance'
import { useTheme, themes } from '@/lib/theme'

import { ThemePicker } from './theme-picker'

const Preview = () => {
  const appearance = useAppearance()

  return (
    <figure
      aria-label='Diff preview'
      ref={(node) => {
        if (node !== null) {
          showPalette(node, appearance)
        }
      }}
      className='shrink-0 overflow-hidden rounded-lg border border-border bg-background text-foreground shadow-pinned'
    >
      <div className='flex items-center justify-between bg-wash px-3 py-1.5 text-xs text-muted-foreground'>
        <span>profile.ts</span>
        <span>Preview</span>
      </div>
      <div className='overflow-x-auto font-mono code-size whitespace-nowrap'>
        <div className='px-3'>
          <span className='token comment'>{'  // Load the current profile'}</span>
        </div>
        <div className='bg-line-del px-3'>
          <span className='text-sign-del'>− </span>
          <span className='token keyword'>const</span> name ={' '}
          <span className='token string'>&quot;Guest&quot;</span>
        </div>
        <div className='bg-line-add px-3'>
          <span className='text-sign-add'>+ </span>
          <span className='token keyword'>const</span> name ={' '}
          <span className='token function'>getProfile</span>
          <span className='token punctuation'>&lt;</span>
          <span className='token class-name'>User</span>
          <span className='token punctuation'>&gt;(</span>
          <span className='token number'>42</span>
          <span className='token punctuation'>).</span>name
        </div>
      </div>
    </figure>
  )
}

const resetTheme = () => {
  restoreAppearance()
}

/** Keep the editor readable even when a reviewer picks identical text and background colours. */
const SettingsSurface = ({ children }: { children: ReactNode }) => {
  const theme = useTheme()

  return (
    <div
      className='flex min-h-0 flex-1 bg-popover text-popover-foreground max-md:flex-col'
      data-slot='dialog-body'
      data-theme={theme}
    >
      {children}
    </div>
  )
}

const themeControls = [
  {
    group: 'Theme',
    title: `Interface theme ${themes.map((entry) => entry.name).join(' ')}`,
    field: <ThemePicker field='preset' />,
  },
  { group: 'Theme', title: 'Syntax theme highlighting', field: <ThemePicker field='syntax' /> },
]

const themeCount = `${String(themes.length)} available`

export { themeControls, themeCount, Preview, resetTheme, SettingsSurface }
