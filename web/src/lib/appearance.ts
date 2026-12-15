import { useSyncExternalStore } from 'react'

import { catalog } from '../../../theme-palettes.ts'
import { COLORS } from './appearance-colors'
import { CODE_SIZES, PREFS_KEY } from './review-prefs-store'

const SIZES = {
  'ui-scale': { title: 'Interface size', min: 80, max: 125, step: 5, start: 100, unit: '%' },
  'code-weight': { title: 'Code weight', min: 100, max: 900, step: 100, start: 400, unit: '' },
  'code-leading': {
    title: 'Line height',
    min: 1.2,
    max: 2.2,
    step: 0.025,
    start: 1.625,
    unit: '×',
  },
  density: { title: 'Spacing', min: 80, max: 125, step: 5, start: 100, unit: '%' },
  rounding: { title: 'Corner radius', min: 0, max: 200, step: 10, start: 100, unit: '%' },
}

const FONTS = {
  'interface-font': {
    title: 'Interface font',
    start: 'Geist',
    choices: ['Arial', 'Helvetica Neue', 'Verdana', 'Georgia', 'Trebuchet MS'],
  },
  'code-font': {
    title: 'Code font',
    start: 'Geist Mono',
    choices: ['Menlo', 'Consolas', 'Courier New', 'Fira Code', 'JetBrains Mono'],
  },
}

const tokens = Object.values(COLORS).flatMap((group) => Object.keys(group))
const KEY = 'adiff-appearance'
const FONT_PATTERN = /^[\p{L}\p{M}\p{N} ._&'()+-]{1,100}$/u
const HEX_PATTERN = /^#[\da-f]{6}(?:[\da-f]{2})?$/iu

type Appearance = Record<string, string | number>
type Edit = { action: 'set'; key: string; value: string } | { action: 'reset'; key?: string }
type Size = keyof typeof SIZES
type Font = keyof typeof FONTS

const rules = {
  sizes: { ...SIZES, 'code-size': { ...CODE_SIZES, step: 1 } },
  presets: catalog.map(({ id }) => id),
  syntax: Object.keys(COLORS.Syntax),
  fonts: Object.keys(FONTS),
  colors: tokens,
  fontPattern: FONT_PATTERN.source,
  hexPattern: HEX_PATTERN.source,
}

/** Runs in the head before first paint as well as when React reads the saved settings. */
const parseAppearance = (source: string, config: typeof rules): Appearance => {
  const values: unknown = JSON.parse(source)

  if (typeof values !== 'object' || values === null || Array.isArray(values)) {
    return {}
  }

  const font = new RegExp(config.fontPattern, 'u')
  const hex = new RegExp(config.hexPattern, 'iu')
  const sizes = Object.entries(config.sizes)

  const styles = new Set(
    config.presets.flatMap((id) => config.syntax.map((key) => `${id}-${key}-italic`)),
  )

  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => {
      const range = sizes.find(([name]) => name === key)?.[1]

      if (range !== undefined) {
        return typeof value === 'number' && value >= range.min && value <= range.max
      }

      if (typeof value !== 'string') {
        return false
      }

      if (key === 'preset' || key === 'syntax') {
        return config.presets.includes(value) || (key === 'syntax' && value === 'auto')
      }

      if (config.fonts.includes(key)) {
        return font.test(value)
      }

      return (
        (styles.has(key) && (value === 'on' || value === 'off')) ||
        (hex.test(value) &&
          config.presets.some(
            (preset) =>
              key.startsWith(`${preset}-`) && config.colors.includes(key.slice(preset.length + 1)),
          ))
      )
    }),
  )
}

const apply = (values: Appearance, config: typeof rules, target: HTMLElement) => {
  const theme = String(values['preset'] ?? 'warm')
  const { style } = target
  const syntax = String(values['syntax'] ?? 'auto')

  target.dataset['theme'] = theme
  target.dataset['syntax'] = syntax

  Object.keys(config.sizes).forEach((name) => {
    const value = values[name]
    const unit = name === 'code-size' ? 'px' : ''

    style.setProperty(`--${name}`, value === undefined ? '' : `${String(value)}${unit}`)
  })

  config.fonts.forEach((name) => {
    const value = values[name]

    style.setProperty(`--${name}`, value === undefined ? '' : JSON.stringify(value))
  })

  config.colors.forEach((name) => {
    const prefix = syntax !== 'auto' && name.startsWith('tk-') ? syntax : theme

    style.setProperty(`--${name}`, String(values[`${prefix}-${name}`] ?? ''))
  })

  config.syntax.forEach((token) => {
    const key = `${token}-italic`
    const value = values[`${syntax === 'auto' ? theme : syntax}-${key}`]

    const css = value === 'on' ? 'italic' : 'normal'

    style.setProperty(`--${key}`, value === undefined ? '' : css)
  })
}

const KEY_V2 = 'adiff-page-theme'

/** The previous page kept the preset and code size separately. */
const readLocal = (keys: { theme: string; appearance: string; prefs: string }) => {
  const saved = localStorage.getItem(keys.theme)

  if (saved !== null) {
    return saved
  }

  const legacy: unknown = JSON.parse(localStorage.getItem(keys.appearance) ?? '{}')
  const old = typeof legacy === 'object' && legacy !== null ? legacy : {}
  const prefs: unknown = JSON.parse(localStorage.getItem(keys.prefs) ?? '{}')

  return JSON.stringify({
    ...old,
    preset: localStorage.getItem('adiff-theme'),
    'code-size':
      typeof prefs === 'object' && prefs !== null && 'codeSize' in prefs
        ? prefs.codeSize
        : undefined,
  })
}

const keys = { theme: KEY_V2, appearance: KEY, prefs: PREFS_KEY }

const APPEARANCE_SCRIPT = `try{
  const rules = ${JSON.stringify(rules)};
  const saved = (${parseAppearance.toString()})((${readLocal.toString()})(${JSON.stringify(keys)}), rules);
  const root = document.documentElement;
  (${apply.toString()})(saved, rules, root)
}catch{}`

const empty: Appearance = {}
let cache: Appearance | null = null
const listeners = new Set<() => void>()
const edits = new Set<(edit: Edit) => void>()

const subscribeEdits = (listener: (edit: Edit) => void) => {
  edits.add(listener)

  return () => {
    edits.delete(listener)
  }
}

const read = () => {
  try {
    return parseAppearance(readLocal(keys), rules)
  } catch {
    return empty
  }
}

const getAppearance = () => {
  cache ??= read()

  return cache
}

const showPalette = (node: HTMLElement, values: Appearance) => {
  apply(values, rules, node)
}

let preview: Appearance | null = null
const visible = () => preview ?? getAppearance()

const paint = () => {
  const values = visible()

  apply(values, rules, document.documentElement)

  listeners.forEach((listener) => {
    listener()
  })
}

const previewTheme = (key: 'preset' | 'syntax', id?: string) => {
  if (preview === null && id === undefined) {
    return
  }

  preview = id === undefined ? null : { ...getAppearance(), [key]: id }
  paint()
}

const save = (values: Appearance) => {
  cache = values
  preview = null
  paint()

  try {
    localStorage.setItem(KEY_V2, JSON.stringify(values))
  } catch {
    // Storage can be blocked. The page still keeps the changes until reload.
  }
}

const setAppearance = (key: string, value?: string | number) => {
  const next = { ...getAppearance() }

  if (value === undefined) {
    delete next[key]
  } else {
    next[key] = value
  }

  save(next)

  edits.forEach((listener) => {
    listener(
      value === undefined ? { action: 'reset', key } : { action: 'set', key, value: String(value) },
    )
  })
}

const restoreAppearance = () => {
  save(empty)

  edits.forEach((listener) => {
    listener({ action: 'reset' })
  })
}

const receiveAppearance = (values: Appearance) => {
  if (JSON.stringify(values) !== JSON.stringify(getAppearance())) {
    save(parseAppearance(JSON.stringify(values), rules))
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

const useAppearance = () => useSyncExternalStore(subscribe, visible, () => empty)
const useSavedAppearance = () => useSyncExternalStore(subscribe, getAppearance, () => empty)

export {
  APPEARANCE_SCRIPT,
  getAppearance,
  previewTheme,
  useSavedAppearance,
  receiveAppearance,
  subscribeEdits,
  FONTS,
  FONT_PATTERN,
  HEX_PATTERN,
  restoreAppearance,
  setAppearance,
  showPalette,
  SIZES,
  useAppearance,
}

export type { Edit, Font, Size }
