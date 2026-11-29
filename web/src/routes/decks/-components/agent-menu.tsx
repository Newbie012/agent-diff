import { ChevronDown, ClipboardCopy, Play, Settings, SquareTerminal } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { useReviewListener } from '@/hooks/use-review-listener'
import { getConnectPrompt, getTerminalCommand } from '@/lib/agents'

import { TakeOverItem, useCopy } from './take-over'

type ListenerModel = ReturnType<typeof useReviewListener>

const getChosen = (listener: NonNullable<ListenerModel['listener']>) =>
  listener.agents.find((agent) => agent.id === listener.chosen) ?? null

/**
 * Every way to bring an agent to this review: start another installed one headless, paste a
 * prompt into an agent already open, or paste a command that opens the chosen one in a terminal.
 */
const AgentMenu = ({
  model,
  isHeard,
  onSettings,
}: {
  model: ListenerModel
  isHeard: boolean
  onSettings: () => void
}) => {
  const copy = useCopy()
  const { listener, isBusy, branch } = model

  if (listener === null) {
    return null
  }

  const chosen = getChosen(listener)
  const others = listener.agents.filter((agent) => agent.isInstalled && agent.id !== chosen?.id)
  const { worktree } = listener

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button aria-label='Agent options' size='icon-xs' variant='ghost'>
            <ChevronDown />
          </Button>
        }
      />
      <DropdownMenuContent>
        <TakeOverItem copy={copy} model={model} />
        {isHeard
          ? null
          : others.map((agent) => (
              <DropdownMenuItem
                disabled={isBusy || worktree === null}
                key={agent.id}
                onClick={() => void model.handleStart(agent.id)}
              >
                <Play />
                {`Start a headless ${agent.label}`}
              </DropdownMenuItem>
            ))}
        {isHeard || others.length === 0 ? null : <DropdownMenuSeparator />}
        <DropdownMenuItem
          disabled={worktree === null}
          onClick={() => {
            if (worktree !== null) {
              void copy(getConnectPrompt(worktree, branch), 'Prompt copied: paste it to your agent')
            }
          }}
        >
          <ClipboardCopy />
          Copy a prompt for your agent
        </DropdownMenuItem>
        {chosen === null ? null : (
          <DropdownMenuItem
            disabled={worktree === null}
            onClick={() => {
              if (worktree !== null) {
                void copy(
                  getTerminalCommand(chosen.interactive, worktree, branch),
                  `Command copied: paste it in a terminal to open ${chosen.label}`,
                )
              }
            }}
          >
            <SquareTerminal />
            {`Copy a terminal command for ${chosen.label}`}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSettings}>
          <Settings />
          Agent settings…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export { AgentMenu, getChosen }
