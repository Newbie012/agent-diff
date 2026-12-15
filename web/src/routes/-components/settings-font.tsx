import { Combobox } from '@base-ui/react/combobox'
import { Check, ChevronDown, Search } from 'lucide-react'
import { useState } from 'react'

import { FONT_PATTERN, FONTS, setAppearance, useAppearance } from '@/lib/appearance'
import type { Font } from '@/lib/appearance'
import { insertPastedText } from '@/lib/paste-text'
import { useTheme } from '@/lib/theme'
import { listFonts } from '@/lib/theme.functions'

const Family = ({ family }: { family: string }) => (
  <span
    className='min-w-0 flex-1 truncate font-sample'
    ref={(node) => {
      node?.style.setProperty('--sample-family', JSON.stringify(family))
    }}
  >
    {family}
  </span>
)

const FontMenu = ({ start, custom }: { start: string; custom: string }) => {
  const theme = useTheme()

  return (
    <Combobox.Portal>
      <Combobox.Positioner align='end' className='z-50' sideOffset={4}>
        <Combobox.Popup
          data-theme={theme}
          className='flex font-picker flex-col overflow-hidden rounded-lg border border-input bg-popover p-1 text-sm text-popover-foreground shadow-sheet'
        >
          <div className='mx-2 flex shrink-0 items-center gap-2 border-b border-ring px-0.5 text-subtle'>
            <Search aria-hidden className='size-4' />
            <Combobox.Input
              aria-label='Search fonts'
              className='h-9 w-full min-w-0 bg-transparent text-foreground outline-none placeholder:text-subtle max-md:text-base'
              onPaste={insertPastedText}
              placeholder='Search fonts…'
            />
          </div>
          <Combobox.Empty className='px-2 text-xs text-muted-foreground empty:hidden'>
            No matching fonts
          </Combobox.Empty>
          <Combobox.List className='mt-1 min-h-0 overflow-y-auto overscroll-contain'>
            {(family: string) => (
              <Combobox.Item
                className='flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 outline-none select-none data-highlighted:bg-secondary max-md:h-10 data-selected:bg-secondary/60'
                key={family}
                value={family}
              >
                <Family family={family} />
                {family === start ? <span className='text-2xs text-subtle'>default</span> : null}
                {family === custom ? <span className='text-2xs text-subtle'>use name</span> : null}
                <Combobox.ItemIndicator>
                  <Check aria-hidden className='size-3.5' />
                </Combobox.ItemIndicator>
              </Combobox.Item>
            )}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  )
}

const fontOptions = (
  {
    start,
    value,
    choices,
    families,
  }: { start: string; value: string; choices: string[]; families: string[] },
  query: string,
) => {
  const available = families.length === 0 ? choices : families

  const items = [
    ...new Set([start, value, ...available.filter((family) => FONT_PATTERN.test(family))]),
  ]

  const typed = query.trim()
  const matched = items.some((family) => family.toLowerCase().includes(typed.toLowerCase()))
  const custom = !matched && FONT_PATTERN.test(typed) ? typed : ''

  if (custom !== '') {
    items.push(custom)
  }

  return { items, custom }
}

const FontPicker = ({ name }: { name: Font }) => {
  const { title, start, choices } = FONTS[name]
  const value = String(useAppearance()[name] ?? start)
  const [families, setFamilies] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const { items, custom } = fontOptions({ start, value, choices, families }, query)

  const load = async () => {
    try {
      setFamilies(await listFonts())
    } catch {
      setFamilies([])
    }
  }

  return (
    <Combobox.Root
      items={items}
      onInputValueChange={setQuery}
      onOpenChange={(open) => {
        if (open && families.length === 0) {
          void load()
        }
      }}
      onValueChange={(family) => {
        if (family !== null) {
          setAppearance(name, family === start ? undefined : family)
        }
      }}
      value={value}
    >
      <Combobox.Trigger
        aria-label={title}
        className='flex h-8 min-w-0 flex-1 items-center justify-between gap-2 rounded-md border border-input bg-popover px-2.5 text-start text-ui text-foreground outline-none hover:border-muted-foreground focus-visible:ring-2 focus-visible:ring-ring'
      >
        <Family family={value} />
        <ChevronDown aria-hidden className='size-3.5 shrink-0 text-subtle' />
      </Combobox.Trigger>
      <FontMenu custom={custom} start={start} />
    </Combobox.Root>
  )
}

export { FontPicker }
