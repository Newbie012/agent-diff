import { createServerFn } from '@tanstack/react-start'

import { pullStatesInputSchema } from '@/lib/pull-link'
import { getPullStates } from '@/lib/pull-state.server'

export const loadPullStates = createServerFn({ method: 'POST' })
  .validator(pullStatesInputSchema)
  .handler(({ data }) => getPullStates(data.pulls))
