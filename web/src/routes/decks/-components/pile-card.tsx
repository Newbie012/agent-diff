import { LocateFixed } from 'lucide-react'
import type { ReactNode } from 'react'

import { IconButton } from '@/components/icon-button'
import { cn } from '@/lib/utils'
import type { ReviewThread } from '@/lib/view-types'

import type { ThreadActions } from './line-thread'
import { ThreadBody } from './line-thread'
import { STAND_TONES, StandGlyph } from './stand-mark'
import { getCardStand, StandWord } from './thread-head'
import { Ago } from './thread-parts'
import type { ThreadsLead } from './use-threads-lead'

const splitPath = (path: string) => {
  const at = path.lastIndexOf('/') + 1

  return { dir: path.slice(0, at), base: path.slice(at) }
}

const getLines = (thread: ReviewThread) =>
  thread.start === thread.end
    ? String(thread.start)
    : `${String(thread.start)}–${String(thread.end)}`

/** Where a thread is: its file and lines in mono, the reading order in words. */
const Where = ({ thread }: { thread: ReviewThread }) => {
  if (thread.isAboutBranch) {
    return <span className='font-medium text-foreground'>Reading order</span>
  }

  const { dir, base } = splitPath(thread.file)

  return (
    <span className='min-w-0 truncate font-mono' title={thread.file}>
      <span className='text-subtle'>{dir}</span>
      <span className='font-medium text-foreground'>{base}</span>
      <span className='text-subtle'>{`:${getLines(thread)}`}</span>
    </span>
  )
}

const Tag = ({ children }: { children: ReactNode }) => (
  <span className='shrink-0 rounded-sm bg-secondary px-1.5 text-2xs whitespace-nowrap text-muted-foreground'>
    {children}
  </span>
)

/** Where the locate button goes: the layer a thread the branch moved past was read in, else its line. */
const getPlaceLabel = (thread: ReviewThread) => {
  const [layer] = thread.layers
  const name = splitPath(thread.file).base

  return thread.isMovedPast
    ? `Open in ${layer === undefined ? name : `layer ${String(layer)}`}, near line ${String(thread.start)}`
    : `Open in the diff, at line ${String(thread.start)}`
}

const getGone = (thread: ReviewThread) =>
  thread.start === thread.end
    ? `line ${String(thread.start)} is gone`
    : `lines ${getLines(thread)} are gone`

type ThreadCode = NonNullable<ThreadsLead['code'][string]>

const CODE_SAID: Readonly<Record<ThreadCode['said'], string | null>> = {
  changed: 'Changed since you commented',
  before: 'Before the change',
  now: null,
}

const SIGNS = { add: '+', del: '−', ctx: '', gap: '' } as const

/**
 * The code under the thread, as the diff draws it: your lines marked in the gutter, struck out in
 * red when they changed, and what replaced them in green, six rows at most.
 */
const CardCode = ({ code, stand }: { code: ThreadCode; stand: ReviewThread['stand'] }) => {
  const said = CODE_SAID[code.said]

  return (
    <div className='border-b border-border bg-background py-1.5'>
      {said === null ? null : <div className='px-3 pt-0.5 pb-1.5 text-xs text-subtle'>{said}</div>}
      <div className='grid font-mono text-xs/5'>
        {code.rows.map((row, index) => (
          <div
            className={cn(
              'thread-code-row',
              row.op === 'add' && 'bg-line-add',
              row.op === 'del' && 'bg-line-del',
            )}
            key={`${row.op}:${String(row.old)}:${String(row.new)}`}
          >
            <span className={cn('grid place-items-center', STAND_TONES[stand])}>
              {code.marked[index] === true ? <StandGlyph stand={stand} /> : null}
            </span>
            <span className='pe-1.5 text-end text-subtle tabular-nums'>{row.old ?? ''}</span>
            <span className='pe-1.5 text-end text-subtle tabular-nums'>{row.new ?? ''}</span>
            <span
              className={cn(
                'text-center',
                row.op === 'add' && 'text-sign-add',
                row.op === 'del' && 'text-sign-del',
              )}
            >
              {SIGNS[row.op]}
            </span>
            <span
              className='overflow-hidden pe-3 text-ellipsis whitespace-pre'
              // The server highlights the rows, as it does every row of the diff.
              dangerouslySetInnerHTML={{ __html: row.html }}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

interface CardProps {
  thread: ReviewThread
  lead: ThreadsLead
  deck: string
  live: Parameters<typeof ThreadBody>[0]['live']
  revision: number
  actions: ThreadActions
}

/** A thread, the card the diff draws, with the code it is about inside it. */
const PileCard = ({ thread, lead, ...rest }: CardProps) => {
  const placed = lead.placed(thread)
  const stand = getCardStand(placed.root, placed.replies)
  const code = lead.code[thread.id]
  const isCurrent = lead.current?.id === thread.id
  const count = placed.replies.length + 1
  const newest = placed.replies.at(-1)?.at ?? placed.root.at

  return (
    <article
      className={cn(
        'grid scroll-mt-14 overflow-hidden rounded-lg border bg-wash font-sans text-sm',
        isCurrent && 'border-foreground/22',
        !isCurrent && stand === 'asked' && 'border-stand-asked/45',
        !isCurrent && stand !== 'asked' && 'border-border',
      )}
      data-thread-card={thread.id}
      data-thread-current={isCurrent ? '' : undefined}
      // Reaching for a card's Reply or Settle puts the cursor on it first.
      onFocusCapture={() => {
        lead.pick(thread.id)
      }}
    >
      <div className='flex h-8 min-w-0 items-center gap-1.5 border-b border-border px-3 text-xs'>
        <StandWord stand={stand} />
        <button
          className='flex min-w-0 items-center text-start'
          onClick={() => {
            lead.pick(thread.id)
          }}
          type='button'
        >
          <Where thread={thread} />
        </button>
        {thread.isMovedPast ? <Tag>{getGone(thread)}</Tag> : null}
        {thread.isOutdated && !thread.isMovedPast ? <Tag>Code changed</Tag> : null}
        <span className='flex-1' />
        <span className='shrink-0 whitespace-nowrap text-subtle tabular-nums'>
          {`${String(count)} ${count === 1 ? 'message' : 'messages'} ·`}
        </span>
        <span className='shrink-0'>
          <Ago at={newest} />
        </span>
        {thread.isAboutBranch ? null : (
          <span className='-me-1.5 shrink-0'>
            <IconButton
              label={getPlaceLabel(thread)}
              onClick={() => {
                lead.showInDiff(thread)
              }}
              size='icon-xs'
              variant='ghost'
            >
              <LocateFixed />
            </IconButton>
          </span>
        )}
      </div>
      {code === undefined ? null : <CardCode code={code} stand={stand} />}
      <ThreadBody
        {...rest}
        isCurrent={isCurrent}
        thread={{ ...placed, isOutdated: code === undefined && placed.isOutdated }}
      />
    </article>
  )
}

export { getLines, PileCard, splitPath }
export type { CardProps }
