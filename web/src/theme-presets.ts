import plugin from 'tailwindcss/plugin'

import presets from '../../theme-defaults.json' with { type: 'json' }

// oxlint-disable-next-line import/no-default-export -- Tailwind loads the plugin from the default export.
export default plugin((api) => {
  for (const [name, colors] of Object.entries(presets)) {
    const selector = `[data-theme='${name}']`
    const variables = Object.entries(colors).map(([token, value]) => [`--${token}`, value] as const)

    api.addBase({
      [name === 'warm' ? `:root, ${selector}` : selector]: {
        colorScheme: name === 'light' ? 'light' : 'dark',
        ...Object.fromEntries(variables),
      },
    })
  }
})
