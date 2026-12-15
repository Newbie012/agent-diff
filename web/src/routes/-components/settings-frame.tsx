import { RotateCcw, Search as SearchIcon } from 'lucide-react'

import { DialogClose } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { cn } from '@/lib/utils'

import { AppearanceGlyph, KeysGlyph, ReviewGlyph } from './settings-glyphs'

type Section = 'review' | 'appearance' | 'keys'

const SECTION_NAMES: Record<Section, string> = {
  review: 'Review',
  appearance: 'Appearance',
  keys: 'Keys',
}

const SECTION_GLYPHS: Record<Section, () => React.JSX.Element> = {
  review: ReviewGlyph,
  appearance: AppearanceGlyph,
  keys: KeysGlyph,
}

const NavItem = ({
  section,
  current,
  onPick,
}: {
  section: Section
  current: Section | null
  onPick: (section: Section) => void
}) => (
  <button
    aria-current={current === section ? 'page' : undefined}
    className={cn(
      'group/nav flex h-8 w-full shrink-0 press items-center gap-2.5 rounded-md px-2.5 text-start text-ui text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:w-auto',
      current === section && 'bg-secondary text-foreground',
    )}
    onClick={() => {
      onPick(section)
    }}
    type='button'
  >
    <span
      className={cn(
        'inline-flex text-subtle group-hover/nav:text-foreground',
        current === section && 'text-foreground',
      )}
    >
      {SECTION_GLYPHS[section]()}
    </span>
    {SECTION_NAMES[section]}
  </button>
)

const SearchField = ({
  query,
  onQuery,
  field,
}: {
  query: string
  onQuery: (query: string) => void
  field: React.RefObject<HTMLInputElement | null>
}) => (
  <label className='mb-2 flex h-8 shrink-0 items-center gap-2 rounded-md border border-border bg-background px-2 text-subtle focus-within:border-ring max-md:mb-0 max-md:w-30 max-md:shrink-0'>
    <SearchIcon aria-hidden className='size-3.5' />
    <input
      aria-label='Search settings and keys'
      className='w-full min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none max-md:text-base'
      onChange={(event) => {
        onQuery(event.currentTarget.value)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && query !== '') {
          event.preventDefault()
          event.stopPropagation()
          onQuery('')
        }
      }}
      placeholder='Search'
      ref={field}
      type='search'
      value={query}
    />
    {query === '' ? null : <Kbd>Esc</Kbd>}
  </label>
)

const SettingsHeader = ({
  crumb,
  onRestore,
}: {
  crumb: string
  onRestore: (() => void) | null
}) => (
  <div className='flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border ps-7 pe-3 max-md:ps-4'>
    <div className='text-ui text-muted-foreground'>
      <span className='max-md:hidden'>
        Settings <span className='mx-1.5 text-subtle'>/</span>
      </span>
      <span className='font-medium text-foreground'>{crumb}</span>
    </div>
    <div className='flex items-center gap-1.5'>
      {onRestore === null ? null : (
        <button
          className='flex h-7 press items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring'
          onClick={onRestore}
          type='button'
        >
          <RotateCcw aria-hidden className='size-3.25' />
          Restore defaults
        </button>
      )}
      <DialogClose
        render={
          <button
            aria-label='Close'
            className='flex h-7 press items-center rounded-md px-1.5 outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring'
            type='button'
          />
        }
      >
        <Kbd>Esc</Kbd>
      </DialogClose>
    </div>
  </div>
)

/** The sheet's sidebar: the search over settings and keys, then its sections. */
const SettingsNav = ({
  current,
  onPick,
  query,
  onQuery,
  field,
}: {
  current: Section | null
  onPick: (section: Section) => void
  query: string
  onQuery: (query: string) => void
  field: React.RefObject<HTMLInputElement | null>
}) => (
  <nav
    aria-label='Settings sections'
    className='flex w-52 shrink-0 flex-col gap-0.5 border-e border-border bg-wash p-2.5 max-md:w-full max-md:flex-row max-md:items-center max-md:gap-2 max-md:overflow-x-auto max-md:border-e-0 max-md:border-b'
  >
    <SearchField field={field} onQuery={onQuery} query={query} />
    <NavItem current={current} onPick={onPick} section='review' />
    <NavItem current={current} onPick={onPick} section='appearance' />
    <div className='mx-2.5 mt-3.5 mb-1 text-2xs font-medium text-subtle max-md:hidden'>
      Reference
    </div>
    <NavItem current={current} onPick={onPick} section='keys' />
    <div className='mt-auto px-2.5 pb-1 text-2xs text-subtle max-md:hidden'>
      <Kbd>,</Kbd> settings · <Kbd>?</Kbd> keys
    </div>
  </nav>
)

export { SECTION_NAMES, SettingsHeader, SettingsNav }
export type { Section }
