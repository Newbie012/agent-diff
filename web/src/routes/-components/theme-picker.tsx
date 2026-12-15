import { Combobox } from '@base-ui/react/combobox'
import { Check, ChevronDown, Link2, Search } from 'lucide-react'

import { previewTheme, setAppearance, useSavedAppearance } from '@/lib/appearance'
import { insertPastedText } from '@/lib/paste-text'
import { themes } from '@/lib/theme'

type Field = 'preset' | 'syntax'

const label = (id: string) => themes.find((theme) => theme.id === id)?.name ?? 'Match interface'
const ids = (items: typeof themes) => items.map((theme) => theme.id)

const groups = [
  { label: 'adiff', items: ids(themes.filter((entry) => entry.source === 'adiff')) },
  {
    label: 'Light',
    items: ids(themes.filter((entry) => entry.source === 'Shiki' && entry.type === 'light')),
  },
  {
    label: 'Dark',
    items: ids(themes.filter((entry) => entry.source === 'Shiki' && entry.type === 'dark')),
  },
]

const syntaxGroups = [{ label: 'Automatic', items: ['auto'] }, ...groups]

const Swatch = ({ id }: { id: string }) =>
  id === 'auto' ? (
    <span aria-hidden className='grid w-12 place-items-center text-muted-foreground'>
      <Link2 className='size-3.5' />
    </span>
  ) : (
    <span
      aria-hidden
      data-theme={id}
      className='flex theme-swatch shrink-0 items-center justify-center rounded-sm bg-background ring-1 ring-border'
    >
      <span />
      <span />
      <span />
      <span />
    </span>
  )

const Options = ({ field }: { field: Field }) => (
  <Combobox.List className='mt-1 min-h-0 overflow-y-auto overscroll-contain'>
    {(group: (typeof groups)[number]) => (
      <Combobox.Group key={group.label} items={group.items}>
        <Combobox.GroupLabel className='flex h-7 items-center gap-2 px-2 text-2xs font-medium text-subtle after:h-px after:flex-1 after:bg-border'>
          {group.label}
        </Combobox.GroupLabel>
        <Combobox.Collection>
          {(id: string) => (
            <Combobox.Item
              value={id}
              key={id}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') {
                  previewTheme(field, id)
                }
              }}
              className='flex h-8 cursor-pointer items-center gap-3 rounded-md px-2 text-ui outline-none select-none hover:bg-secondary data-highlighted:bg-secondary max-md:h-10 data-selected:bg-secondary/60'
            >
              <Swatch id={id} />
              <span className='min-w-0 flex-1 truncate'>{label(id)}</span>
              <Combobox.ItemIndicator>
                <Check aria-hidden className='size-3.5' />
              </Combobox.ItemIndicator>
            </Combobox.Item>
          )}
        </Combobox.Collection>
      </Combobox.Group>
    )}
  </Combobox.List>
)

const Menu = ({ theme, field }: { theme: string; field: Field }) => (
  <Combobox.Portal>
    <Combobox.Positioner align='end' sideOffset={4} className='z-50'>
      <Combobox.Popup
        data-theme={theme}
        className='flex theme-picker flex-col overflow-hidden rounded-lg border border-input bg-popover p-1 text-popover-foreground shadow-sheet'
      >
        <div className='mx-2 flex shrink-0 items-center gap-2 border-b border-ring px-0.5 text-subtle'>
          <Search aria-hidden className='size-4' />
          <Combobox.Input
            aria-label='Search themes'
            placeholder='Search themes…'
            onPaste={insertPastedText}
            className='h-9 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-subtle max-md:text-base'
          />
        </div>
        <Combobox.Empty className='px-2 py-3 text-xs text-muted-foreground empty:hidden'>
          No matching themes
        </Combobox.Empty>
        <Options field={field} />
      </Combobox.Popup>
    </Combobox.Positioner>
  </Combobox.Portal>
)

const clearPreview = () => {
  previewTheme('preset')
}

const mounted = (node: HTMLDivElement | null) => (node === null ? undefined : clearPreview)

const ThemePicker = ({ field }: { field: Field }) => {
  const values = useSavedAppearance()
  const theme = String(values['preset'] ?? 'warm')
  const isSyntax = field === 'syntax'
  const value = isSyntax ? String(values['syntax'] ?? 'auto') : theme
  const title = isSyntax ? 'Syntax theme' : 'Interface theme'

  return (
    <div
      ref={mounted}
      className='flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3.5 py-2 last:border-b-0'
    >
      <span className='flex-1 text-ui'>{title}</span>
      <Combobox.Root
        items={isSyntax ? syntaxGroups : groups}
        itemToStringLabel={label}
        value={value}
        onItemHighlighted={(id, details) => {
          if (details.reason === 'keyboard') {
            previewTheme(field, id)
          }
        }}
        onOpenChange={(open) => {
          if (!open) {
            previewTheme(field)
          }
        }}
        onValueChange={(id) => {
          if (id !== null) {
            setAppearance(field, id === 'auto' ? undefined : id)
          }
        }}
      >
        <Combobox.Trigger
          aria-label={title}
          className='flex h-8 w-64 min-w-0 items-center gap-2.5 rounded-md border border-input bg-popover px-2.5 text-start text-ui text-foreground outline-none hover:border-muted-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:w-full'
        >
          <Swatch id={value} />
          <span className='min-w-0 flex-1 truncate'>{label(value)}</span>
          <ChevronDown aria-hidden className='size-3.5 shrink-0 text-subtle' />
        </Combobox.Trigger>
        <Menu theme={theme} field={field} />
      </Combobox.Root>
    </div>
  )
}

export { ThemePicker }
