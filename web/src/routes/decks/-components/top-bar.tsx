import { ArrowLeft, ArrowRight, ChevronsRight, Copy, Ellipsis, FileText, Link } from 'lucide-react'

import { IconButton } from '@/components/icon-button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/components/ui/toast'
import type { LiveState } from '@/lib/live-schema'
import { SHORTCUTS } from '@/lib/shortcuts'
import type { DeckSummary, PointView } from '@/lib/view-types'

interface TopBarProps {
  summary: DeckSummary
  view: PointView
  live: LiveState
  index: number
  hasNextOpen: boolean
  onStep: (step: number) => void
  onNextOpen: () => void
  onCopyLink: () => Promise<void>
}

const PointMenu = ({
  deck,
  point,
  onCopyLink: handleCopyLink,
}: {
  deck: string
  point: string
  onCopyLink: () => Promise<void>
}) => {
  const toast = useToast()

  const copy = async (text: string, title: string) => {
    await navigator.clipboard.writeText(text)
    toast.add({ title })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<IconButton label='More actions' variant='ghost' />}>
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem
          onClick={() => {
            void handleCopyLink()
          }}
        >
          <Link />
          Copy link
          <DropdownMenuShortcut>{SHORTCUTS.copyLink.keys.join('')}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            void copy(point, 'Point id copied')
          }}
        >
          <Copy />
          Copy point id
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            void copy(`~/review-decks/${deck}/points/${point}.md`, 'File path copied')
          }}
        >
          <FileText />
          Copy point file path
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const TopBar = ({
  summary,
  view,
  live,
  index,
  hasNextOpen,
  onStep: handleStep,
  onNextOpen: handleNextOpen,
  onCopyLink: handleCopyLink,
}: TopBarProps) => {
  const answered = summary.points.filter((point) => Boolean(live.answers[point.id]?.choice)).length

  return (
    <header className='sticky top-0 z-10 flex h-14 items-center gap-1 border-b border-border bg-background px-3 xl:ms-70 xl:me-85'>
      <IconButton
        disabled={index <= 0}
        label='Previous point'
        onClick={() => {
          handleStep(-1)
        }}
        shortcut={SHORTCUTS.previous}
      >
        <ArrowLeft />
      </IconButton>
      <span className='min-w-16 text-center text-sm text-muted-foreground tabular-nums'>
        {index + 1} / {summary.points.length}
      </span>
      <IconButton
        disabled={index >= summary.points.length - 1}
        label='Next point'
        onClick={() => {
          handleStep(1)
        }}
        shortcut={SHORTCUTS.next}
      >
        <ArrowRight />
      </IconButton>
      <span className='mx-1 flex h-5'>
        <Separator orientation='vertical' />
      </span>
      <IconButton
        disabled={!hasNextOpen}
        label='Next point waiting for you'
        onClick={handleNextOpen}
        shortcut={SHORTCUTS.nextOpen}
      >
        <ChevronsRight />
      </IconButton>
      <span className='ms-auto me-2 text-sm text-muted-foreground tabular-nums'>
        {answered} of {summary.points.length} answered
      </span>
      <PointMenu deck={summary.name} onCopyLink={handleCopyLink} point={view.id} />
    </header>
  )
}

export { TopBar }
