import { Check } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from '@/components/ui/dialog'
import type { useReviewListener } from '@/hooks/use-review-listener'
import type { AgentId } from '@/lib/agents'
import { insertPastedText } from '@/lib/paste-text'
import { cn } from '@/lib/utils'

import { PICK_ROW } from './review-search'

type ListenerModel = ReturnType<typeof useReviewListener>
type Agent = NonNullable<ListenerModel['listener']>['agents'][number]

const AgentRow = ({
  agent,
  isPicked,
  onPick,
}: {
  agent: Agent
  isPicked: boolean
  onPick: () => void
}) => (
  <li>
    <button
      aria-current={isPicked ? 'true' : undefined}
      className={cn(PICK_ROW, !agent.isInstalled && 'opacity-60')}
      data-autofocus={isPicked ? true : undefined}
      onClick={onPick}
      type='button'
    >
      <span className='grid size-5 shrink-0 place-items-center text-success'>
        {isPicked ? <Check aria-hidden className='size-3.5' /> : null}
      </span>
      <span className='grid min-w-0 gap-0.5'>
        <span className='text-sm text-foreground'>{agent.label}</span>
        <span className='truncate font-mono text-xs text-subtle'>
          {agent.isInstalled ? (agent.path ?? agent.bin) : 'not found in your shell'}
        </span>
      </span>
    </button>
  </li>
)

const CommandField = ({
  label,
  hint,
  value,
  fallback,
  onChange,
}: {
  label: string
  hint: string
  value: string
  fallback: string
  onChange: (value: string) => void
}) => (
  <label className='grid gap-1.5'>
    <span className='flex items-baseline justify-between gap-3 text-xs text-muted-foreground'>
      <span>{label}</span>
      {value === fallback ? null : (
        <button
          className='text-subtle hover:text-foreground'
          onClick={(event) => {
            event.preventDefault()
            onChange(fallback)
          }}
          type='button'
        >
          Reset
        </button>
      )}
    </span>
    <textarea
      className='min-h-14 resize-y rounded-lg border border-border bg-composer px-2.5 py-2 font-mono text-xs/5 text-foreground outline-none focus:border-muted-foreground'
      onChange={(event) => {
        onChange(event.target.value)
      }}
      onPaste={insertPastedText}
      spellCheck={false}
      value={value}
    />
    <span className='text-xs text-subtle'>{hint}</span>
  </label>
)

const SettingsForm = ({ model, onDone }: { model: ListenerModel; onDone: () => void }) => {
  const { listener } = model
  const [picked, setPicked] = useState<AgentId>(listener?.chosen ?? 'claude')

  const [edits, setEdits] = useState<
    Partial<Record<AgentId, { headless: string; interactive: string }>>
  >({})

  if (listener === null) {
    return null
  }

  const agent = listener.agents.find((each) => each.id === picked)

  const edit = edits[picked] ?? {
    headless: agent?.headless ?? '',
    interactive: agent?.interactive ?? '',
  }

  const change = (field: 'headless' | 'interactive', value: string) => {
    setEdits({ ...edits, [picked]: { ...edit, [field]: value } })
  }

  const save = async () => {
    await model.handleSave({ agent: picked, ...edit })
    onDone()
  }

  return (
    <>
      <DialogBody>
        <ul className='m-0 grid list-none grid-cols-2 gap-0.5 p-2'>
          {listener.agents.map((each) => (
            <AgentRow
              agent={each}
              isPicked={each.id === picked}
              key={each.id}
              onPick={() => {
                setPicked(each.id)
              }}
            />
          ))}
        </ul>
        {agent === undefined ? null : (
          <div className='grid gap-4 border-t border-border p-4'>
            <CommandField
              fallback={agent.defaultHeadless}
              hint='Runs in the review’s worktree, in your shell, so aliases work. The prompt is added last.'
              label='Headless command'
              onChange={(value) => {
                change('headless', value)
              }}
              value={edit.headless}
            />
            <CommandField
              fallback={agent.defaultInteractive}
              hint='What “Copy a terminal command” starts. The prompt is added last.'
              label='Terminal command'
              onChange={(value) => {
                change('interactive', value)
              }}
              value={edit.interactive}
            />
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <span className='min-w-0 flex-1 truncate font-mono'>{listener.configPath}</span>
        <Button disabled={model.isBusy} onClick={() => void save()} size='sm'>
          Save
        </Button>
      </DialogFooter>
    </>
  )
}

/** Which agent answers this review, and the commands that start it. */
const AgentSettings = ({
  model,
  isOpen,
  onOpenChange,
}: {
  model: ListenerModel
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}) => (
  <Dialog onOpenChange={onOpenChange} open={isOpen}>
    <DialogContent variant='sheet'>
      <DialogHeader title='Agent' />
      {isOpen ? (
        <SettingsForm
          model={model}
          onDone={() => {
            onOpenChange(false)
          }}
        />
      ) : null}
    </DialogContent>
  </Dialog>
)

export { AgentSettings }
