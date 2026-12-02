import { Check, LocateFixed, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getEntryKey, isReadInPanel } from '@/lib/review-panel'
import type { PanelDraft, PanelEntry, PanelRemark } from '@/lib/review-panel'
import type { ReviewThread } from '@/lib/view-types'

import { CommentForm } from './comment-form'
import { Button } from './panel-parts'
import { RoomPanel } from './room'
import type { useReviewActs } from './use-review-acts'

type Acts = ReturnType<typeof useReviewActs>

const RemarkButtons = ({
  remark,
  acts,
  onWrite,
}: {
  remark: PanelRemark
  acts: Acts
  onWrite: () => void
}) => {
  if (remark.state === 'dismissed') {
    return (
      <Button
        label='Restore'
        onClick={() => {
          void acts.remark(remark, 'restore')
        }}
      />
    )
  }

  return (
    <>
      <Button
        isFilled
        label='Accept'
        onClick={() => {
          void acts.remark(remark, 'accept')
        }}
      />
      <Button
        label='Dismiss'
        onClick={() => {
          void acts.remark(remark, 'dismiss')
        }}
      />
      <Button label='Reply' onClick={onWrite} />
    </>
  )
}

const DraftButtons = ({
  draft,
  acts,
  onWrite,
}: {
  draft: PanelDraft
  acts: Acts
  onWrite: () => void
}) => (
  <>
    <Button label='Reword' onClick={onWrite} />
    <Button
      label='Drop'
      onClick={() => {
        void acts.draft(draft, null)
      }}
    />
  </>
)

/** Under the cursor a remark or a held note offers what it can do; a thread's card holds its own. */
const EntryActions = ({ entry, acts }: { entry: PanelEntry; acts: Acts }) => {
  const [isWriting, setIsWriting] = useState(false)

  if (entry.kind === 'thread') {
    return null
  }

  const handleWrite = () => {
    setIsWriting(true)
  }

  return (
    <div className='mb-2 px-3.5'>
      <RoomPanel isOpen={isWriting}>
        <CommentForm
          draftKey={`panel:${getEntryKey(entry)}`}
          isFocused
          onCancel={() => {
            setIsWriting(false)
          }}
          initialText={entry.kind === 'draft' ? entry.draft.body : undefined}
          onSubmit={async (body) => {
            const isDone = await (entry.kind === 'remark'
              ? acts.remark(entry.remark, 'reply', body)
              : acts.draft(entry.draft, body))

            if (isDone) {
              setIsWriting(false)
            }

            return isDone
          }}
          placeholder={entry.kind === 'draft' ? 'Reword the note' : 'Write back to the remark'}
          submitLabel={entry.kind === 'draft' ? 'Save' : 'Reply'}
        />
      </RoomPanel>
      <RoomPanel isOpen={!isWriting}>
        <div className='flex flex-wrap gap-1.5'>
          {entry.kind === 'remark' ? (
            <RemarkButtons acts={acts} onWrite={handleWrite} remark={entry.remark} />
          ) : (
            <DraftButtons acts={acts} draft={entry.draft} onWrite={handleWrite} />
          )}
        </div>
      </RoomPanel>
    </div>
  )
}

/** One icon on a row, named by its tooltip and its label. */
const Tool = ({
  label,
  onClick: handleClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) => (
  <Tooltip>
    <TooltipTrigger
      render={
        <button
          aria-label={label}
          className='grid size-6 press place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground'
          onClick={handleClick}
          type='button'
        />
      }
    >
      {children}
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
)

interface ThreadTools {
  /** Takes the diff to where the thread is: its line, or its layer near the line it was on. */
  go: (thread: ReviewThread) => void
  settle: (thread: ReviewThread) => void
}

const getGoLabel = (entry: PanelEntry & { kind: 'thread' }) => {
  const { thread } = entry

  if (!isReadInPanel(entry)) {
    return `Go to line ${String(thread.start)}`
  }

  const name = thread.file.split('/').at(-1) ?? thread.file

  return `Open in ${thread.layerAddress === null ? name : `layer ${thread.layerAddress}`}, near line ${String(thread.start)}`
}

const CAN_SETTLE = new Set(['answered', 'asked'])

const ThreadRowTools = ({
  entry,
  acts,
  tools,
}: {
  entry: PanelEntry & { kind: 'thread' }
  acts: Acts
  tools: ThreadTools
}) => {
  const { thread } = entry

  return (
    <>
      {thread.file === '' ? null : (
        <Tool
          label={getGoLabel(entry)}
          onClick={() => {
            tools.go(thread)
          }}
        >
          <LocateFixed aria-hidden className='size-3.5' />
        </Tool>
      )}
      {CAN_SETTLE.has(thread.stand) && !thread.isSettled ? (
        <Tool
          label='Settle'
          onClick={() => {
            tools.settle(thread)
          }}
        >
          <Check aria-hidden className='size-3.5' />
        </Tool>
      ) : null}
      <Tool
        label='Remove'
        onClick={() => {
          void acts.remove(thread)
        }}
      >
        <Trash2 aria-hidden className='size-3.5' />
      </Tool>
    </>
  )
}

/** The icons a row offers on hover: what its section lets you do to it, without opening it. */
const RowTools = ({
  entry,
  acts,
  tools,
}: {
  entry: PanelEntry
  acts: Acts
  tools: ThreadTools
}) => {
  if (entry.kind === 'thread') {
    return entry.thread.state === 'removed' ? null : (
      <ThreadRowTools acts={acts} entry={entry} tools={tools} />
    )
  }

  if (entry.kind === 'draft') {
    return (
      <Tool
        label='Drop'
        onClick={() => {
          void acts.draft(entry.draft, null)
        }}
      >
        <Trash2 aria-hidden className='size-3.5' />
      </Tool>
    )
  }

  return entry.remark.state === 'dismissed' ? null : (
    <>
      <Tool
        label='Accept'
        onClick={() => {
          void acts.remark(entry.remark, 'accept')
        }}
      >
        <Check aria-hidden className='size-3.5' />
      </Tool>
      <Tool
        label='Dismiss'
        onClick={() => {
          void acts.remark(entry.remark, 'dismiss')
        }}
      >
        <X aria-hidden className='size-3.5' />
      </Tool>
    </>
  )
}

export { EntryActions, getGoLabel, RowTools }
