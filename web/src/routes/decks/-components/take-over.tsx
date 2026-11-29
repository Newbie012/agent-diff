import { SquareTerminal } from 'lucide-react'

import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useToast } from '@/components/ui/toast'
import type { useReviewListener } from '@/hooks/use-review-listener'
import { getResumeCommand } from '@/lib/agents'

type ListenerModel = ReturnType<typeof useReviewListener>
type Copy = (text: string, title: string) => Promise<void>

/** Puts text on the clipboard and says so in a toast. */
const useCopy = (): Copy => {
  const toast = useToast()

  return async (text, title) => {
    await navigator.clipboard.writeText(text)
    toast.add({ title })
  }
}

/**
 * Stops the headless run and hands its session to the reviewer's terminal: the command that
 * resumes it, told to carry on, goes on the clipboard first, while the click still counts as the
 * reviewer's, then the run stops.
 */
const takeOver = async ({ model, copy }: { model: ListenerModel; copy: Copy }) => {
  const { listener, branch } = model
  const run = listener?.run ?? null
  const worktree = listener?.worktree ?? null
  const agent = listener?.agents.find((each) => each.label === run?.agent) ?? null

  if (worktree === null || run === null || agent === null) {
    return
  }

  await copy(
    getResumeCommand({
      resume: run.resume,
      interactive: agent.interactive,
      worktree,
      branch,
    }),
    'Resume command copied · paste it in a terminal',
  )

  await model.handleStop()
}

/** The agent menu's way to take a running headless agent over, first in the menu while it runs. */
const TakeOverItem = ({ model, copy }: { model: ListenerModel; copy: Copy }) =>
  model.listener?.run?.state === 'running' && model.listener.worktree !== null ? (
    <>
      <DropdownMenuItem
        disabled={model.isBusy}
        onClick={() => {
          void takeOver({ model, copy })
        }}
      >
        <SquareTerminal />
        Take over in your terminal
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  ) : null

export { takeOver, TakeOverItem, useCopy }
