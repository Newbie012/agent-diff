import plugin from 'tailwindcss/plugin'

import { catalog, presets } from '../../theme-palettes.ts'

const variable = ([key, value]: [string, string]) => {
  const style = value === 'on' ? 'italic' : 'normal'
  const css = key.endsWith('-italic') ? style : value

  return [`--${key}`, css] as const
}

// oxlint-disable-next-line import/no-default-export -- Tailwind loads the plugin from the default export.
export default plugin((api) => {
  for (const { id, type } of catalog) {
    const selector = `[data-theme='${id}']`
    const variables = Object.entries(presets[id] ?? {}).map((entry) => variable(entry))

    api.addBase({
      [id === 'warm' ? `:root, ${selector}` : selector]: {
        colorScheme: type,
        ...Object.fromEntries(variables),
      },
      [`[data-theme][data-syntax='${id}']`]: Object.fromEntries(
        variables.filter(([key]) => key.startsWith('--tk-')),
      ),
    })
  }
})
