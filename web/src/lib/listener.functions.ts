import { createServerFn } from '@tanstack/react-start'
import * as v from 'valibot'

import { saveAgentConfig } from '@/lib/agent-config.server'
import { AGENT_IDS } from '@/lib/agents'
import {
  getListener,
  ListenerRefusedError,
  startListener,
  stopListener,
} from '@/lib/listener.server'
import { findReviewAddress } from '@/lib/review-link.server'
import { reviewTargetOnlySchema } from '@/lib/review-schema'

const agentIdSchema = v.picklist(AGENT_IDS)

export const loadListener = createServerFn({ method: 'GET' })
  .validator(reviewTargetOnlySchema)
  .handler(({ data }) => getListener(findReviewAddress(data)))

export const startHeadless = createServerFn({ method: 'POST' })
  .validator(v.object({ ...reviewTargetOnlySchema.entries, agent: v.optional(agentIdSchema) }))
  .handler(async ({ data }) => {
    try {
      await startListener(findReviewAddress(data), data.agent)

      return { ok: true as const, error: null }
    } catch (error) {
      if (error instanceof ListenerRefusedError) {
        return { ok: false as const, error: error.message }
      }

      throw error
    }
  })

export const stopHeadless = createServerFn({ method: 'POST' })
  .validator(reviewTargetOnlySchema)
  .handler(({ data }) => {
    stopListener(findReviewAddress(data))

    return { ok: true as const }
  })

export const saveAgentSettings = createServerFn({ method: 'POST' })
  .validator(
    v.object({
      agent: agentIdSchema,
      headless: v.optional(v.string()),
      interactive: v.optional(v.string()),
    }),
  )
  .handler(async ({ data }) => {
    await saveAgentConfig(data)

    return { ok: true as const }
  })
