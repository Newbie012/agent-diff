import { createServerFn } from '@tanstack/react-start'
import * as v from 'valibot'

import { ask } from './adiff-process.server'

const values = v.record(v.string(), v.union([v.string(), v.number()]))
const themeAnswer = v.object({ theme: v.object({ configured: v.boolean(), values }) })
const unsupported = v.object({ error: v.object({ type: v.literal('UnknownCommand') }) })

const request = v.variant('action', [
  v.object({ action: v.literal('show') }),
  v.object({ action: v.literal('seed'), values }),
  v.object({ action: v.literal('set'), key: v.string(), value: v.string() }),
  v.object({ action: v.literal('reset'), key: v.optional(v.string()) }),
])

const fields = ['--fields', 'configured,values']

const run = (change: v.InferOutput<typeof request>) => {
  switch (change.action) {
    case 'show': {
      return ask(['theme', 'show', ...fields])
    }

    case 'seed': {
      return ask(
        ['theme', 'apply', '--file', '-', '--if-missing', ...fields],
        JSON.stringify(change.values),
      )
    }

    case 'set': {
      return ask(['theme', 'set', '--name', change.key, '--value', change.value, ...fields])
    }

    case 'reset': {
      return ask(
        change.key === undefined
          ? ['theme', 'reset', ...fields]
          : ['theme', 'reset', '--name', change.key, ...fields],
      )
    }

    default: {
      throw new Error('Unknown theme action')
    }
  }
}

export const syncTheme = createServerFn({ method: 'POST' })
  .validator(request)
  .handler(async ({ data }) => {
    const { answer } = await run(data)

    if (v.is(unsupported, answer)) {
      return null
    }

    return v.parse(themeAnswer, answer).theme
  })

export const listFonts = createServerFn({ method: 'GET' }).handler(async () => {
  const { answer } = await ask(['theme', 'fonts'])
  const parsed = v.safeParse(v.object({ fonts: v.array(v.string()) }), answer)

  return parsed.success ? parsed.output.fonts : []
})
