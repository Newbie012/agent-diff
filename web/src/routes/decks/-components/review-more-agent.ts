import { Sparkles, Square, SquareTerminal } from 'lucide-react'

import { getTerminalCommand } from '@/lib/agents'

import { getChosen } from './agent-menu'
import type { MoreAction } from './review-more-rows'
import type { PhoneProps } from './review-phone'
import { takeOver, useCopy } from './take-over'

/** The agent's actions: start one when nobody answers, or take the running one over. */
const useAgentActions = (props: PhoneProps): MoreAction[] => {
  const copy = useCopy()
  const model = props.listener
  const { listener } = model

  const worktree = listener?.worktree ?? null

  if (listener === null || worktree === null) {
    return []
  }

  const chosen = getChosen(listener)
  const isRunning = listener.run?.state === 'running'

  return [
    {
      id: 'start',
      icon: Sparkles,
      label: `Start ${chosen?.label ?? 'an agent'}`,
      note: 'It reads your comments and answers them in the background',
      isShown: !isRunning && !listener.isListening && chosen !== null,
      onPress: () => {
        if (chosen !== null) {
          void model.handleStart(chosen.id)
        }
      },
    },
    {
      id: 'take-over',
      icon: SquareTerminal,
      label: 'Take over in your terminal',
      note: 'Copies a command that resumes its session, and stops it here',
      isShown: isRunning,
      onPress: () => {
        void takeOver({ model, copy })
      },
    },
    {
      id: 'stop',
      icon: Square,
      label: `Stop ${listener.run?.agent ?? 'the agent'}`,
      isShown: isRunning,
      onPress: () => {
        void model.handleStop()
      },
    },
    {
      id: 'terminal',
      icon: SquareTerminal,
      label: 'Copy a terminal command',
      note: `Opens ${chosen?.label ?? 'the agent'} in this worktree, already listening`,
      isShown: !isRunning && chosen !== null,
      onPress: () => {
        if (chosen !== null) {
          void copy(
            getTerminalCommand(chosen.interactive, worktree, model.branch),
            'Command copied · paste it in a terminal',
          )
        }
      },
    },
  ]
}

export { useAgentActions }
