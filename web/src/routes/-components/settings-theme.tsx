import { Check } from 'lucide-react'
import type { ReactNode } from 'react'

import { restoreAppearance, showPalette, useAppearance } from '@/lib/appearance'
import { setTheme, THEME_NAMES, THEMES, useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

import { resetCodeSize } from './code-size'

/** A small sketch of the review page, drawn in a theme's own tokens by `data-theme` on its root. */
const ThemeSketch = () => (
  <span aria-hidden className='flex h-15 border-b border-border bg-wash'>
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
  const appearance = useAppearance()

  return (
    <div className='grid grid-cols-3 gap-3 p-3.5 max-md:gap-1.5 max-md:p-2'>
      {THEMES.map((name) => (
        <button
          aria-pressed={theme === name}
          className={cn(
            'flex press flex-col overflow-hidden rounded-lg border border-border bg-background text-start outline-none focus-visible:ring-2 focus-visible:ring-ring',
            theme === name && 'ring-2 ring-ring',
          )}
          data-theme={name}
          data-theme-choice={name}
          ref={(node) => {
            if (node !== null) {
              showPalette(node, name, appearance)
            }
          }}
          key={name}
          onClick={() => {
            setTheme(name)
          }}
          type='button'
        >
          <ThemeSketch />
          <span className='flex items-center justify-between px-2.5 py-2 text-ui text-foreground max-md:justify-center max-md:px-1.5'>
            {THEME_NAMES[name]}
            {theme === name ? (
              <span className='grid size-4 place-items-center rounded-full bg-foreground text-background max-md:hidden'>
                <Check aria-hidden className='size-3' strokeWidth={3} />
              </span>
            ) : null}
          </span>
        </button>
      ))}
    </div>
  )
}

const Preview = () => {
  const theme = useTheme()
  const appearance = useAppearance()

  return (
    <figure
      aria-label='Diff preview'
      ref={(node) => {
        if (node !== null) {
          showPalette(node, theme, appearance)
        }
      }}
      className='shrink-0 overflow-hidden rounded-lg border border-border bg-background text-foreground shadow-pinned'
    >
      <div className='flex items-center justify-between bg-wash px-3 py-1.5 text-xs text-muted-foreground'>
        <span>example.ts</span>
        <span>Preview</span>
      </div>
      <div className='overflow-x-auto font-mono code-size whitespace-nowrap'>
        <div className='bg-line-del px-3'>
          <span className='text-sign-del'>− </span>
          <span className='token keyword'>const</span> name ={' '}
          <span className='token string'>&quot;old&quot;</span>
        </div>
        <div className='bg-line-add px-3'>
          <span className='text-sign-add'>+ </span>
          <span className='token keyword'>const</span> name ={' '}
          <span className='token function'>read</span>(<span className='token number'>42</span>)
        </div>
      </div>
    </figure>
  )
}

const resetTheme = () => {
  restoreAppearance()
  setTheme('warm')
  resetCodeSize()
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

export { Preview, resetTheme, SettingsSurface, ThemeCards }
