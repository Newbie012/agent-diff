import { useState } from 'react'
import type { ComponentProps } from 'react'

import { Hint } from '@/components/icon-button'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import type { useReviewListener } from '@/hooks/use-review-listener'
import { cn } from '@/lib/utils'

import { AgentMenu, getChosen } from './agent-menu'
import { AgentSettings } from './agent-settings'
import { countThreads, getStatus } from './listener-status'
import type { StatusThread } from './listener-status'
import { PhoneNav, ReviewHeader } from './review-chrome'

type ListenerModel = ReturnType<typeof useReviewListener>

const getRunNote = ({ listener }: ListenerModel) => {
  const run = listener?.run

  if (run === null || run === undefined || run.state === 'running') {
    return run?.lines.at(-1) ?? ''
  }

  return run.state === 'stopped' ? 'Stopped' : `Ended: ${run.lines.at(-1) ?? ''}`
}

const ListenerLog = ({ lines }: { lines: string[] }) => (
  <CollapsibleContent>
    <ol className='m-0 grid max-h-48 list-none gap-0.5 overflow-auto border-b border-border bg-wash px-3 py-2 font-mono text-xs/5 text-muted-foreground'>
      {lines.length === 0 ? <li className='text-subtle'>Nothing yet</li> : null}
      {lines.map((line, index) => (
        <li className='wrap-break-word' key={`${String(index)}-${line}`}>
          {line}
        </li>
      ))}
    </ol>
  </CollapsibleContent>
)

const ListenerNote = ({ note, isFailure }: { note: string; isFailure: boolean }) =>
  note === '' ? null : (
    <Hint label={note}>
      <span className={cn('max-w-64 truncate', isFailure ? 'text-destructive' : 'text-subtle')}>
        {note}
      </span>
    </Hint>
  )

/** The header's right end: who answers this review, and a headless agent when nobody does. */
const ListenerStatus = ({ model, threads }: { model: ListenerModel; threads: StatusThread[] }) => {
  const { listener, isBusy, failure } = model
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const run = listener?.run ?? null
  const isRunning = run?.state === 'running'
  const { working, waiting } = countThreads(model, threads)
  const isHeard = listener?.isListening === true || isRunning || working > 0

  if (listener === null) {
    return null
  }

  const chosen = getChosen(listener)

  return (
    <span className='flex h-6 min-w-0 items-center gap-2'>
      {isHeard || chosen === null ? null : (
        <Button
          disabled={isBusy || listener.worktree === null}
          onClick={() => void model.handleStart(chosen.id)}
          size='xs'
          title={`${getStatus(model, working)}${waiting > 0 ? ` · ${String(waiting)} waiting` : ''}. Start a headless ${chosen.label} to answer it.`}
          variant='outline'
        >
          <span aria-hidden className='me-0.5 size-1.5 rounded-full bg-subtle' />
          Start agent
        </Button>
      )}
      {isHeard ? (
        <span className='inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap'>
          <span aria-hidden className='size-1.5 shrink-0 rounded-full bg-success' />
          <span className='truncate text-foreground'>{getStatus(model, working)}</span>
        </span>
      ) : null}
      {isHeard || run !== null || failure !== null ? (
        <ListenerNote isFailure={failure !== null} note={failure ?? getRunNote(model)} />
      ) : null}
      {run === null ? null : (
        <span className='shrink-0'>
          <CollapsibleTrigger size='sm'>Log</CollapsibleTrigger>
        </span>
      )}
      {isRunning ? (
        <Button disabled={isBusy} onClick={() => void model.handleStop()} size='xs' variant='ghost'>
          Stop
        </Button>
      ) : null}
      <AgentMenu
        isHeard={isHeard}
        model={model}
        onSettings={() => {
          setIsSettingsOpen(true)
        }}
      />
      <AgentSettings isOpen={isSettingsOpen} model={model} onOpenChange={setIsSettingsOpen} />
    </span>
  )
}

type HeaderProps = Omit<ComponentProps<typeof ReviewHeader>, 'children'>

/** The review's header with who is answering it, and that agent's log folding open under it. */
const ListenedHeader = ({
  model,
  phone,
  ...header
}: HeaderProps & {
  model: ListenerModel
  phone: ComponentProps<typeof PhoneNav>
}) => (
  <Collapsible>
    <PhoneNav {...phone} />
    <ReviewHeader {...header}>
      <ListenerStatus model={model} threads={header.block.threads} />
    </ReviewHeader>
    <ListenerLog lines={model.listener?.run?.lines ?? []} />
  </Collapsible>
)

export { ListenedHeader }
