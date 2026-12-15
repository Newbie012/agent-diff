import { APPEARANCE_SCRIPT, setAppearance, useAppearance } from './appearance'

const THEMES = ['warm', 'black', 'light'] as const

type Theme = (typeof THEMES)[number]

const THEME_NAMES: Record<Theme, string> = { warm: 'Warm', black: 'Black', light: 'Light' }

const THEME_SCRIPT = APPEARANCE_SCRIPT

const useTheme = (): Theme => {
  const { preset } = useAppearance()

  return THEMES.find((name) => name === preset) ?? 'warm'
}

const setTheme = (theme: Theme) => {
  const apply = () => {
    setAppearance('preset', theme)
  }

  if (
    'startViewTransition' in document &&
    !globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    document.startViewTransition(apply)
  } else {
    apply()
  }
}

export { setTheme, THEME_NAMES, THEME_SCRIPT, THEMES, useTheme }

export type { Theme }
