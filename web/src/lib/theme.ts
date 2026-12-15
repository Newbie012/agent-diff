import { useSyncExternalStore } from 'react'

import { APPEARANCE_SCRIPT, applyAppearance } from './appearance'
import { CODE_SIZES, PREFS_KEY } from './review-prefs-store'

/**
 * The page's theme, per viewer: warm (the default), black or light.
 * It lives on <html data-theme>, so every token in index.css follows it, and in localStorage. The
 * inline THEME_SCRIPT applies the stored one before the first paint, so a reload never flashes.
 */
const THEMES = ['warm', 'black', 'light'] as const

type Theme = (typeof THEMES)[number]

const THEME_NAMES: Record<Theme, string> = { warm: 'Warm', black: 'Black', light: 'Light' }

const THEME_KEY = 'adiff-theme'
const DEFAULT_THEME: Theme = 'warm'

const isTheme = (value: unknown): value is Theme =>
  typeof value === 'string' && (THEMES as readonly string[]).includes(value)

/** Runs in <head> before the body paints; it must not throw where storage is blocked. */
const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(${JSON.stringify(THEMES)}.indexOf(t)>-1)document.documentElement.dataset.theme=t}catch(e){};${APPEARANCE_SCRIPT}
try {
  const px = JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_KEY)}))?.codeSize;
  if(typeof px==='number' && px>=${String(CODE_SIZES.min)} && px<=${String(CODE_SIZES.max)}) document.documentElement.style.setProperty('--code-size',px+'px')
} catch{}`

const listeners = new Set<() => void>()

const readTheme = (): Theme => {
  const shown = document.documentElement.dataset['theme']

  return isTheme(shown) ? shown : DEFAULT_THEME
}

const applyTheme = (theme: Theme) => {
  document.documentElement.dataset['theme'] = theme
  applyAppearance(theme)

  listeners.forEach((listener) => {
    listener()
  })
}

/**
 * A theme change cross-fades the whole page at once over 200ms (a view transition), so nothing
 * shows half in one theme and half in the other; the theme switch's pill slides on its own.
 * Without view transitions, or with reduced motion, the theme simply applies.
 */
const setTheme = (theme: Theme) => {
  const isCalm = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches

  if ('startViewTransition' in document && !isCalm) {
    document.startViewTransition(() => {
      applyTheme(theme)
    })
  } else {
    applyTheme(theme)
  }

  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // The choice still holds for this page; it is only not remembered.
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

const useTheme = () => useSyncExternalStore(subscribe, readTheme, () => DEFAULT_THEME)

export { setTheme, THEME_NAMES, THEME_SCRIPT, THEMES, useTheme }

export type { Theme }
