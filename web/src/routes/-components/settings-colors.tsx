import { ChevronRight, Italic, RotateCcw } from 'lucide-react'
import { useCallback, useState } from 'react'

import { IconButton } from '@/components/icon-button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { HEX_PATTERN, setAppearance, useAppearance } from '@/lib/appearance'
import { COLORS } from '@/lib/appearance-colors'
import { holdsQuery } from '@/lib/settings-catalog'
import { themes, isItalic, useSyntax, useTheme } from '@/lib/theme'

import { SettingCard } from './settings-parts'

const RGB_LENGTH = 7
const RADIX = 16
const BYTE_LENGTH = 2

const toHex = (context: CanvasRenderingContext2D, value: string) => {
  context.clearRect(0, 0, 1, 1)
  context.fillStyle = value
  context.fillRect(0, 0, 1, 1)

  const bytes = context.getImageData(0, 0, 1, 1).data
  const hex = [...bytes].map((byte) => byte.toString(RADIX).padStart(BYTE_LENGTH, '0')).join('')

  return `#${hex.endsWith('ff') ? hex.slice(0, -BYTE_LENGTH) : hex}`
}

/** Resolve the preset's OKLCH, RGB and translucent colours to the picker's sRGB hex. */
const getPalette = (node: HTMLElement) => {
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const style = getComputedStyle(node)
  const palette: Record<string, string> = {}

  if (context !== null) {
    for (const colors of Object.values(COLORS)) {
      for (const token of Object.keys(colors)) {
        palette[token] = toHex(context, style.getPropertyValue(`--${token}`).trim())
      }
    }
  }

  return palette
}

interface ColorProps {
  name: string
  title: string
  preset: string
}

const ItalicControl = ({ name, title }: { name: string; title: string }) => {
  const syntax = useSyntax()
  const key = `${name}-italic`
  const setting = useAppearance()[key]
  const token = key.slice(syntax.length + 1)
  const initial = isItalic(syntax, token)
  const enabled = setting === undefined ? initial : setting === 'on'
  const override = enabled ? 'off' : 'on'

  return (
    <IconButton
      size='icon-xs'
      label={`Italic ${title.toLowerCase()}`}
      aria-pressed={enabled}
      variant={enabled ? 'secondary' : 'ghost'}
      onClick={() => {
        setAppearance(key, enabled === initial ? override : undefined)
      }}
    >
      <Italic aria-hidden />
    </IconButton>
  )
}

const ColorField = ({ name, title, preset }: ColorProps) => {
  const appearance = useAppearance()
  const saved = appearance[name]
  const isSyntax = name.includes('-tk-')
  const color = String(saved ?? preset)
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <div className='flex min-w-0 flex-wrap items-center gap-2 px-3 py-1.5 text-xs text-foreground'>
      <label className='flex min-w-20 flex-1 cursor-pointer items-center gap-2 wrap-anywhere'>
        <input
          aria-label={`Pick ${title}`}
          className='size-6 shrink-0 cursor-pointer color-swatch rounded-md border border-input'
          onChange={(event) => {
            setAppearance(name, event.currentTarget.value + color.slice(RGB_LENGTH))
          }}
          type='color'
          value={color.slice(0, RGB_LENGTH)}
        />
        {title}
      </label>
      <input
        aria-invalid={draft !== null && !HEX_PATTERN.test(draft)}
        aria-label={title}
        className='w-22 rounded-md border border-transparent bg-transparent p-1 font-mono text-muted-foreground outline-none hover:border-input focus:border-ring focus:text-foreground aria-invalid:border-destructive max-md:w-24'
        maxLength={9}
        onBlur={() => {
          setDraft(null)
        }}
        onChange={(event) => {
          const text = event.currentTarget.value

          setDraft(text)

          if (HEX_PATTERN.test(text)) {
            setAppearance(name, text)
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur()
          }
        }}
        spellCheck={false}
        type='text'
        value={draft ?? color}
      />
      {isSyntax ? <ItalicControl name={name} title={title} /> : null}
      <IconButton
        disabled={saved === undefined}
        label={`Reset ${title}`}
        onClick={() => {
          setAppearance(name)
        }}
        size='icon-xs'
      >
        <RotateCcw aria-hidden />
      </IconButton>
    </div>
  )
}

const findColors = (query: string) =>
  Object.entries(COLORS)
    .map(([group, colors]) => ({
      group,
      fields: Object.entries(colors).filter(([token, title]) =>
        holdsQuery(
          `Colors colours ${group === 'Syntax' ? 'italic' : ''} ${group} ${title} ${token}`,
          query,
        ),
      ),
    }))
    .filter(({ fields }) => fields.length > 0)

const ColorSettings = ({ query }: { query: string }) => {
  const theme = useTheme()
  const syntax = useSyntax()
  const [palette, setPalette] = useState<Record<string, string>>({})
  const groups = findColors(query)

  const setPreset = useCallback((node: HTMLSpanElement | null) => {
    if (node !== null) {
      setPalette(getPalette(node))
    }
  }, [])

  if (groups.length === 0) {
    return null
  }

  return (
    <SettingCard
      aside='Hex with optional opacity (#RRGGBBAA)'
      title={`${themes.find((entry) => entry.id === theme)?.name ?? ''} colors`}
    >
      <span
        data-theme={theme}
        data-syntax={syntax}
        hidden
        key={`${theme}:${syntax}`}
        ref={setPreset}
      />
      {groups.map(({ group, fields }) => (
        <Collapsible defaultOpen={query !== '' || group === 'Interface'} key={group}>
          <CollapsibleTrigger size='row'>
            <ChevronRight
              aria-hidden
              className='size-3.5 group-data-panel-open/trigger:rotate-90'
            />
            {group}
            {group === 'Syntax' && syntax !== theme ? (
              <span className='text-xs text-subtle'>
                {themes.find((entry) => entry.id === syntax)?.name}
              </span>
            ) : null}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className='grid appearance-colors pb-2'>
              {fields.map(([token, title]) => (
                <ColorField
                  key={token}
                  name={`${group === 'Syntax' ? syntax : theme}-${token}`}
                  preset={palette[token] ?? '#000000'}
                  title={title}
                />
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      ))}
    </SettingCard>
  )
}

export { ColorSettings, findColors }
