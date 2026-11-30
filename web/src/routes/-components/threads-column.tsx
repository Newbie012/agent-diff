import { KeyTip } from '@/components/icon-button'
import { Kbd } from '@/components/ui/kbd'
import { useOnShown } from '@/hooks/use-on-shown'
import type { PileEntry } from '@/lib/threads-first'
import { isHandled } from '@/lib/threads-first'
import { cn } from '@/lib/utils'
import type { ReviewThread } from '@/lib/view-types'

import { getLines, PileCard, splitPath } from './pile-card'
import type { CardProps } from './pile-card'
import { STAND_TONES, StandGlyph } from './stand-mark'
import type { ThreadsLead } from './use-threads-lead'

/** The panel's words for the sections, so the scroll and the panel name them alike. */
const SECTION_TITLES: Readonly<Record<PileEntry['section'], string>> = {
  asked: 'Waiting on you',
  answered: 'Answered, not settled',
  movedOn: 'The branch moved past these',
}

const getTitle = (section: PileEntry['section']) => SECTION_TITLES[section]

const SECTION_TONES: Readonly<Record<PileEntry['section'], string>> = {
  asked: 'text-stand-asked',
  answered: 'text-stand-answered',
  movedOn: 'text-foreground',
}

/** A thread settled in this pass: one grey line where its card was, so nothing below it moves. */
const SettledLine = ({ thread, lead }: { thread: ReviewThread; lead: ThreadsLead }) => {
  const count = thread.turns.length + 1

  return (
    <button
      className='flex h-8 min-w-0 items-center gap-2 rounded-lg border border-border bg-wash px-3 text-start text-xs text-subtle'
      onClick={() => {
        lead.showInDiff(thread)
      }}
      type='button'
    >
      <span className={cn('inline-grid shrink-0', STAND_TONES.settled)}>
        <StandGlyph stand='settled' />
      </span>
      <span className='shrink-0'>Settled</span>
      <span className='shrink-0 font-mono'>
        {thread.isAboutBranch
          ? 'Reading order'
          : `${splitPath(thread.file).base}:${getLines(thread)}`}
      </span>
      <span className='min-w-0 flex-1 truncate text-muted-foreground'>
        {thread.body.split('\n')[0]}
      </span>
      <span className='shrink-0 tabular-nums'>{`${String(count)} messages`}</span>
    </button>
  )
}

/** The threads you went past without settling or answering: open, and above the cursor. */
const getSkipped = (lead: ThreadsLead) => {
  const ids = lead.pile.map((entry) => entry.id)
  const at = lead.current === undefined ? ids.length : ids.indexOf(lead.current.id)

  return ids.slice(0, at).filter((id) => !isHandled(lead.found.get(id)))
}

const getSaid = (lead: ThreadsLead, skipped: readonly string[]) => {
  if (lead.left === 0) {
    return 'Every thread is handled'
  }

  return skipped.length > 0 ? null : `${String(lead.left)} left`
}

/**
 * Where the scroll ends, one quiet line: the threads you went past, as a way back to the first of
 * them, else how many are left, and the way back to the diff.
 */
const EndLine = ({ lead, onTurn }: { lead: ThreadsLead; onTurn: () => void }) => {
  const skipped = getSkipped(lead)
  const said = getSaid(lead, skipped)

  return (
    <div className='flex items-center gap-2 px-1 pt-4 text-xs text-subtle'>
      {said === null ? (
        <button
          className='text-muted-foreground hover:text-foreground'
          onClick={() => {
            lead.pick(skipped[0] ?? null)
          }}
          type='button'
        >
          {`${String(skipped.length)} skipped above`}
        </button>
      ) : (
        <span>{said}</span>
      )}
      <span aria-hidden>·</span>
      <button
        className='inline-flex items-center gap-1.5 hover:text-foreground'
        onClick={onTurn}
        type='button'
      >
        <Kbd>T</Kbd>
        goes back to the diff
      </button>
    </div>
  )
}

const groupBySection = (pile: readonly PileEntry[]) =>
  pile.reduce<{ section: PileEntry['section']; ids: string[] }[]>((groups, entry) => {
    const last = groups.at(-1)

    if (last?.section === entry.section) {
      last.ids.push(entry.id)
    } else {
      groups.push({ section: entry.section, ids: [entry.id] })
    }

    return groups
  }, [])

interface ColumnProps extends Omit<CardProps, 'thread'> {
  onTurn: () => void
}

/**
 * The threads view: every thread that needs you, one scroll, in the panel's order, each the card
 * the diff draws with its code inside it. The strip on top names the section the cursor is in, as
 * the diff's names the file.
 */
const ThreadsColumn = ({ onTurn, ...props }: ColumnProps) => {
  const { lead } = props
  const groups = groupBySection(lead.pile)
  const at = lead.current?.id ?? ''

  // The card under the cursor comes to the top of the scroll, under the strip.
  useOnShown(at, () => {
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-thread-card="${CSS.escape(at)}"]`)
        ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    })
  })

  const here =
    lead.pile.find((entry) => entry.id === lead.current?.id)?.section ?? groups[0]?.section

  return (
    <div className='min-h-0 min-w-0 review-diff' data-review-threads>
      <div className='sticky top-0 z-4 flex h-11 items-center gap-2.5 border-b border-border bg-background ps-5 pe-3 text-xs'>
        {here === undefined ? (
          <span className='font-medium text-foreground'>Nothing needs you</span>
        ) : (
          <span className={cn('font-medium', SECTION_TONES[here])}>{getTitle(here)}</span>
        )}
        <span className='text-subtle tabular-nums'>{`${String(lead.left)} left`}</span>
        <span className='flex-1' />
        <KeyTip keys={['↵']}>
          <button
            className='inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50'
            disabled={lead.current === undefined || lead.current.isAboutBranch}
            onClick={() => {
              lead.showInDiff()
            }}
            type='button'
          >
            Show in the diff
          </button>
        </KeyTip>
      </div>
      <div className='grid gap-2.5 px-4 pt-3 pb-24'>
        {groups.map((group, index) => (
          <section className='grid gap-2.5' key={`${group.section}:${String(index)}`}>
            {index === 0 ? null : (
              <h3 className='m-0 -mx-4 mt-3 border-t border-border px-5 pt-3 pb-0.5 text-xs font-medium'>
                <span className={SECTION_TONES[group.section]}>{getTitle(group.section)}</span>
              </h3>
            )}
            {group.ids.map((id) => {
              const thread = lead.found.get(id)

              if (thread === undefined) {
                return null
              }

              return thread.isSettled ? (
                <SettledLine key={id} lead={lead} thread={thread} />
              ) : (
                <PileCard key={id} {...props} thread={thread} />
              )
            })}
          </section>
        ))}
        <EndLine lead={lead} onTurn={onTurn} />
      </div>
    </div>
  )
}

export { ThreadsColumn }
