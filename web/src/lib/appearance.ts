import { useSyncExternalStore } from 'react'

const SIZES = {
  'ui-scale': { title: 'Interface size', min: 80, max: 125, step: 5, start: 100, unit: '%' },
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

const COLORS = {
  Interface: {
    background: 'Background',
    foreground: 'Text',
    'muted-foreground': 'Secondary text',
    subtle: 'Subtle text',
    accent: 'Accent',
    border: 'Borders',
    wash: 'Headers',
    'row-hover': 'Hovered row',
  },
  Diff: {
    'line-add': 'Added line',
    'line-del': 'Removed line',
    'line-selected': 'Selected line',
    'sign-add': 'Plus sign',
    'sign-del': 'Minus sign',
    'row-add': 'Added gutter',
    'row-del': 'Removed gutter',
    'row-selected': 'Selected gutter',
    'scope-add': 'Added scope',
    'scope-add-hover': 'Hovered scope',
    'scope-shadow': 'Scope shadow',
  },
  Syntax: {
    'tk-keyword': 'Keywords',
    'tk-string': 'Strings',
    'tk-number': 'Numbers',
    'tk-comment': 'Code comments',
    'tk-function': 'Functions',
    'tk-attr': 'Attributes',
    'tk-punct': 'Punctuation',
  },
  Comments: {
    bubble: 'Replies',
    'bubble-mine': 'Your replies',
    composer: 'Composer',
    claude: 'Agent',
    'stand-filed': 'Filed',
    'stand-waiting': 'Waiting',
    'stand-answered': 'Answered',
    'stand-asked': 'Asked',
    'stand-settled': 'Settled',
  },
  Controls: {
    popover: 'Popovers',
    'popover-foreground': 'Popover text',
    primary: 'Primary',
    'primary-foreground': 'Primary text',
    secondary: 'Secondary',
    'secondary-foreground': 'Secondary control text',
    muted: 'Muted',
    input: 'Input borders',
    'accent-foreground': 'Accent text',
    ring: 'Focus ring',
    destructive: 'Destructive',
    success: 'Success',
    shot: 'Image backdrop',
    overlay: 'Overlay',
  },
  'Pull requests': {
    'pr-open': 'Open',
    'pr-merged': 'Merged',
    'pr-draft': 'Draft',
    'pr-closed': 'Closed',
  },
}

const tokens = Object.values(COLORS).flatMap((group) => Object.keys(group))
const KEY = 'adiff-appearance'
const FONT_PATTERN = /^[\p{L}\p{N} ._-]{1,80}$/u
const HEX_PATTERN = /^#[\da-f]{6}(?:[\da-f]{2})?$/iu

type Appearance = Record<string, string | number>
type Size = keyof typeof SIZES
type Font = keyof typeof FONTS

const rules = {
  sizes: SIZES,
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

  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => {
      const range = sizes.find(([name]) => name === key)?.[1]

      if (range !== undefined) {
        return typeof value === 'number' && value >= range.min && value <= range.max
      }

      if (typeof value !== 'string') {
        return false
      }

      return config.fonts.includes(key) ? font.test(value) : hex.test(value)
    }),
  )
}

const apply = (
  values: Appearance,
  config: typeof rules,
  target: { style: CSSStyleDeclaration; theme: string },
) => {
  const { style, theme } = target

  for (const name of Object.keys(config.sizes)) {
    style.setProperty(`--${name}`, String(values[name] ?? ''))
  }

  for (const name of config.fonts) {
    const value = values[name]

    style.setProperty(`--${name}`, value === undefined ? '' : JSON.stringify(value))
  }

  for (const name of config.colors) {
    style.setProperty(`--${name}`, String(values[`${theme}-${name}`] ?? ''))
  }
}

const APPEARANCE_SCRIPT = `try{
  const rules = ${JSON.stringify(rules)};
  const saved = (${parseAppearance.toString()})(localStorage.getItem(${JSON.stringify(KEY)})||'{}', rules);
  (${apply.toString()})(saved, rules, {style:document.documentElement.style,theme:document.documentElement.dataset.theme||'warm'})
}catch{}`

const empty: Appearance = {}
let cache: Appearance | null = null
const listeners = new Set<() => void>()

const read = () => {
  try {
    return parseAppearance(localStorage.getItem(KEY) ?? '{}', rules)
  } catch {
    return empty
  }
}

const current = () => {
  cache ??= read()

  return cache
}

const applyAppearance = (theme: string) => {
  apply(current(), rules, { style: document.documentElement.style, theme })
}

const showPalette = (node: HTMLElement, theme: string, values: Appearance) => {
  apply(values, rules, { style: node.style, theme })
}

const save = (values: Appearance) => {
  cache = values
  applyAppearance(document.documentElement.dataset['theme'] ?? 'warm')

  try {
    localStorage.setItem(KEY, JSON.stringify(values))
  } catch {
    // Storage can be blocked. The page still keeps the changes until reload.
  }

  listeners.forEach((listener) => {
    listener()
  })
}

const setAppearance = (key: string, value?: string | number) => {
  const next = { ...current() }

  if (value === undefined) {
    delete next[key]
  } else {
    next[key] = value
  }

  save(next)
}

const restoreAppearance = () => {
  save(empty)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

const useAppearance = () => useSyncExternalStore(subscribe, current, () => empty)

export {
  APPEARANCE_SCRIPT,
  applyAppearance,
  COLORS,
  FONTS,
  FONT_PATTERN,
  HEX_PATTERN,
  restoreAppearance,
  setAppearance,
  showPalette,
  SIZES,
  useAppearance,
}

export type { Font, Size }
