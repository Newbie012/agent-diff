import { useNavigate } from '@tanstack/react-router'

import { useToast } from '@/components/ui/toast'
import { useWindowEvent } from '@/hooks/use-window-event'
import { getNextOpen } from '@/lib/deck-status'
import type { LiveState } from '@/lib/live-schema'
import { isOverlayOpen, isTyping, matches, SHORTCUTS } from '@/lib/shortcuts'
import type { DeckSummary } from '@/lib/view-types'

const useCopyLink = () => {
  const toast = useToast()

  return async () => {
    await navigator.clipboard.writeText(globalThis.location.href)
    toast.add({ title: 'Link copied' })
  }
}

const usePointSteps = (summary: DeckSummary, point: string, live: LiveState) => {
  const navigate = useNavigate()
  const copyLink = useCopyLink()
  const index = summary.points.findIndex((candidate) => candidate.id === point)
  const next = getNextOpen(summary.points, live, point)

  const goTo = (target: string | undefined) => {
    if (target !== undefined) {
      void navigate({ to: '/decks/$deck/$point', params: { deck: summary.name, point: target } })
    }
  }

  const step = (offset: number) => {
    goTo(summary.points[index + offset]?.id)
  }

  useWindowEvent('keydown', (event) => {
    if (isTyping(event.target) || isOverlayOpen()) {
      return
    }

    if (matches(event, SHORTCUTS.previous) || matches(event, SHORTCUTS.next)) {
      step(event.key === 'ArrowLeft' ? -1 : 1)
    }

    if (matches(event, SHORTCUTS.nextOpen)) {
      goTo(next?.id)
    }

    if (matches(event, SHORTCUTS.copyLink)) {
      void copyLink()
    }
  })

  return {
    index,
    hasNextOpen: next !== undefined,
    handleStep: step,
    handleNextOpen: () => {
      goTo(next?.id)
    },
    handleCopyLink: copyLink,
  }
}

export { usePointSteps }
