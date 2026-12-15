import { catalog, presets } from '../../../theme-palettes.ts'
import { APPEARANCE_SCRIPT, useAppearance } from './appearance'

const THEME_SCRIPT = APPEARANCE_SCRIPT

const useTheme = () => String(useAppearance()['preset'] ?? 'warm')

const useSyntax = () => {
  const theme = useTheme()
  const syntax = useAppearance()['syntax'] ?? 'auto'

  return syntax === 'auto' ? theme : String(syntax)
}

const themes = catalog
const isItalic = (id: string, token: string) => presets[id]?.[token] === 'on'

export { THEME_SCRIPT, useTheme, useSyntax, themes, isItalic }
