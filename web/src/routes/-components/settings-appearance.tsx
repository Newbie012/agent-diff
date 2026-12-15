import { RotateCcw } from 'lucide-react'
import { Fragment, useState } from 'react'
import type { ReactNode } from 'react'

import { IconButton } from '@/components/icon-button'
import { FONTS, FONT_PATTERN, setAppearance, SIZES, useAppearance } from '@/lib/appearance'
import type { Font, Size } from '@/lib/appearance'
import { holdsQuery } from '@/lib/settings-catalog'

import { CodeSizeSlider, resetCodeSize, SizeSlider, useCodeSizeSetting } from './code-size'
import { ColorSettings, findColors } from './settings-colors'
import { SettingCard } from './settings-parts'
import { Preview, ThemeCards } from './settings-theme'

const Control = ({
  title,
  changed,
  reset,
  children,
}: {
  title: string
  changed: boolean
  reset: () => void
  children: ReactNode
}) => (
  <div className='flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3.5 py-1 last:border-b-0'>
    <span className='flex-1 text-ui text-foreground'>{title}</span>
    <div className='flex w-64 max-w-full items-center gap-2 text-xs text-muted-foreground max-md:w-full'>
      {children}
      <IconButton disabled={!changed} label={`Reset ${title}`} onClick={reset} size='icon-xs'>
        <RotateCcw aria-hidden />
      </IconButton>
    </div>
  </div>
)

const FontField = ({ name }: { name: Font }) => {
  const { title, start, choices } = FONTS[name]
  const saved = useAppearance()[name]
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <Control
      changed={saved !== undefined}
      reset={() => {
        setAppearance(name)
      }}
      title={title}
    >
      <input
        aria-invalid={draft !== null && draft !== '' && !FONT_PATTERN.test(draft)}
        aria-label={title}
        className='h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-foreground outline-none focus:border-ring aria-invalid:border-destructive'
        list={name}
        onBlur={() => {
          setDraft(null)
        }}
        onChange={(event) => {
          const text = event.currentTarget.value

          setDraft(text)

          if (text.trim() === '' || text === start) {
            setAppearance(name)
          } else if (FONT_PATTERN.test(text)) {
            setAppearance(name, text.trim())
          }
        }}
        placeholder={start}
        spellCheck={false}
        type='text'
        value={draft ?? saved ?? ''}
      />
      <datalist id={name}>
        {[start, ...choices].map((font) => (
          <option key={font} value={font}>
            {font}
          </option>
        ))}
      </datalist>
    </Control>
  )
}

const ScaleField = ({ name }: { name: Size }) => {
  const { title, min, max, step, start, unit } = SIZES[name]
  const value = Number(useAppearance()[name] ?? start)

  return (
    <Control
      changed={value !== start}
      reset={() => {
        setAppearance(name)
      }}
      title={title}
    >
      <SizeSlider
        label={title}
        min={min}
        max={max}
        onChange={(next) => {
          setAppearance(name, next)
        }}
        step={step}
        unit={unit}
        value={value}
      />
      <span className='w-12 text-end tabular-nums'>
        {String(value)}
        {unit}
      </span>
    </Control>
  )
}

const CodeSize = () => {
  const { codeSize, changed } = useCodeSizeSetting()

  return (
    <Control changed={changed} reset={resetCodeSize} title='Code size'>
      <CodeSizeSlider id='code-size-settings' />
      <span className='w-12 text-end tabular-nums'>{String(codeSize)} px</span>
    </Control>
  )
}

const controls = [
  { group: 'Theme', title: 'Warm Black Light', field: <ThemeCards /> },
  { group: 'Typography', title: 'Interface font', field: <FontField name='interface-font' /> },
  { group: 'Typography', title: 'Interface size', field: <ScaleField name='ui-scale' /> },
  { group: 'Typography', title: 'Code font', field: <FontField name='code-font' /> },
  { group: 'Typography', title: 'Code size', field: <CodeSize /> },
  { group: 'Typography', title: 'Line height', field: <ScaleField name='code-leading' /> },
  { group: 'Layout', title: 'Spacing density', field: <ScaleField name='density' /> },
  { group: 'Layout', title: 'Corner radius rounding', field: <ScaleField name='rounding' /> },
]

const findControls = (query: string) =>
  controls.filter(({ title, group }) => holdsQuery(`${group} ${title}`, query))

const countAppearance = (query: string) =>
  findControls(query).length +
  findColors(query).reduce((sum, group) => sum + group.fields.length, 0)

const AppearanceSettings = ({ query = '' }: { query?: string }) => {
  const found = findControls(query)

  return (
    <>
      {query === '' ? (
        <div className='appearance-preview sticky -top-5.5 z-1 -my-5 shrink-0 bg-popover py-5 max-md:py-3'>
          <Preview />
        </div>
      ) : null}
      {['Theme', 'Typography', 'Layout'].map((name) => {
        const rows = found.filter(({ group }) => group === name)

        return rows.length === 0 ? null : (
          <SettingCard
            aside={name === 'Typography' ? 'Choose or type an installed font' : ''}
            key={name}
            title={name}
          >
            {rows.map(({ field, title }) => (
              <Fragment key={title}>{field}</Fragment>
            ))}
          </SettingCard>
        )
      })}
      <ColorSettings query={query} />
    </>
  )
}

export { AppearanceSettings, countAppearance }
