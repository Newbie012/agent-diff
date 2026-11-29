import { ChevronRight, LocateFixed } from 'lucide-react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getEntryKey, getEntryText, getEntryWhere, isReadInPanel } from '@/lib/review-panel'
import type { PanelEntry, PanelSection } from '@/lib/review-panel'
import { cn } from '@/lib/utils'
import type { ReviewThread } from '@/lib/view-types'

import { OpenThread } from './line-thread'
import type { ThreadActions } from './line-thread'
import { EntryActions, RowTools } from './panel-entry-actions'
import { DoneRow, getDoneWord, Row, SectionHead } from './panel-parts'
import { RoomPanel } from './room'
import { getPlaced } from './use-panel'
import type { PanelState, ReviewPanelProps } from './use-panel'

interface SectionProps {
  section: PanelSection
  props: ReviewPanelProps
  state: PanelState
  actions: ThreadActions
}

/** A thread with no line, read where it is listed: the comment card, under its row. */
const PanelCard = ({
  thread,
  props,
  actions,
}: { thread: ReviewThread } & Omit<SectionProps, 'section' | 'state'>) => {
  const name = thread.file.split('/').at(-1) ?? thread.file
  const label = `Open in ${thread.layerAddress === null ? name : `layer ${thread.layerAddress}`}, near line ${String(thread.start)}`
  const placed = getPlaced(thread, props)

  return (
    <div className='mx-1.5 mb-2 grid gap-1.5 font-sans' data-open-card>
      <OpenThread
        actions={actions}
        deck={props.deck}
        isCurrent
        live={props.comments.live}
        revision={props.comments.revision}
        headAction={
          thread.file === '' ? null : (
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    aria-label={label}
                    className='-me-1.5 grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-row-hover hover:text-foreground'
                    onClick={() => {
                      props.onShowLayer(thread)
                    }}
                    type='button'
                  />
                }
              >
                <LocateFixed aria-hidden className='size-3.5' />
              </TooltipTrigger>
              <TooltipContent>{label}</TooltipContent>
            </Tooltip>
          )
        }
        thread={{ ...placed, isOutdated: placed.root.code !== '' }}
      />
    </div>
  )
}

const isRead = (entry: PanelEntry) => entry.kind === 'thread' && entry.thread.unread === 0

const FoldRow = ({
  title,
  count,
  isOpen,
  className,
  onToggle: handleToggle,
}: {
  title: string
  count: number
  isOpen: boolean
  className?: string
  onToggle: () => void
}) => (
  <div className={cn('px-1.5', className)}>
    <button
      className='flex h-8.5 w-full items-center gap-2 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-row-hover max-md:h-12 max-md:px-3 max-md:text-base'
      onClick={handleToggle}
      type='button'
    >
      <ChevronRight
        aria-hidden
        className={cn(
          'size-3 text-subtle transition-transform duration-180 ease-(--e-out) max-md:size-4',
          isOpen && 'rotate-90',
        )}
      />
      {title}
      <span className='font-normal text-subtle tabular-nums'>{count}</span>
    </button>
  </div>
)

const toggleFold = (state: PanelState, key: string) => {
  state.setList({
    ...state.list,
    folds: { ...state.list.folds, [key]: state.list.folds[key] !== true },
  })
}

const Entry = ({
  entry,
  sectionKey,
  ...rest
}: Omit<SectionProps, 'section'> & { entry: PanelEntry; sectionKey: string }) => {
  const { props, state, actions } = rest
  const key = getEntryKey(entry)
  const isOn = state.list.cursor === key
  const isOpen = entry.kind === 'thread' && state.list.open === entry.thread.id

  const done = getDoneWord(entry, props.threads?.pile)

  if (done !== null) {
    return (
      <DoneRow
        entry={entry}
        isOn={isOn}
        onPick={() => {
          state.go(entry, false)
        }}
        said={done}
      />
    )
  }

  return (
    <>
      <Row
        entry={entry}
        isOn={isOn}
        onPick={() => {
          state.go(entry, false)
        }}
        sectionKey={sectionKey}
        tools={
          <RowTools
            acts={props.acts}
            entry={entry}
            tools={{
              go: (thread) => {
                if (entry.kind === 'thread' && !isReadInPanel(entry)) {
                  state.go(entry, false)
                } else {
                  props.onShowLayer(thread)
                }
              },
              settle: (thread) => {
                void actions.handleResolve(getPlaced(thread, props).root, true)
              },
            }}
          />
        }
      />
      {entry.kind === 'thread' ? (
        <RoomPanel isOpen={isOpen}>
          {isOpen ? <PanelCard actions={actions} props={props} thread={entry.thread} /> : null}
        </RoomPanel>
      ) : null}
      {isOn ? <EntryActions acts={props.acts} deck={props.deck} entry={entry} /> : null}
    </>
  )
}

/**
 * A section's rows in adiff's order. On a phone the pile the branch moved past lists its unread
 * threads, and folds the read ones under a row of their own.
 */
const Section = ({ section, ...rest }: SectionProps) => {
  const fresh = section.entries.filter((entry) => !isRead(entry)).length
  const isPile = section.key === 'movedOn'
  const read = isPile ? section.entries.filter(isRead) : []
  const isReadOpen = rest.state.list.folds['read'] === true

  const left = section.entries.filter(
    (entry) => getDoneWord(entry, rest.props.threads?.pile) === null,
  ).length

  return (
    <section>
      <SectionHead count={left} section={section}>
        {isPile && fresh > 0 && rest.props.threads === undefined ? (
          <span className='font-normal text-subtle'>{` · ${String(fresh)} new`}</span>
        ) : null}
      </SectionHead>
      {section.entries.map((entry) => (
        <div
          className={cn(isPile && isRead(entry) && !isReadOpen && 'max-md:hidden')}
          key={getEntryKey(entry)}
        >
          <Entry entry={entry} sectionKey={section.key} {...rest} />
        </div>
      ))}
      {read.length > 0 ? (
        <FoldRow
          className='md:hidden'
          count={read.length}
          isOpen={isReadOpen}
          onToggle={() => {
            toggleFold(rest.state, 'read')
          }}
          title='Read'
        />
      ) : null}
    </section>
  )
}

/** Settled, removed and dismissed fold to one line; opened, each row takes back what was done. */
const FoldedSection = ({ section, props, state }: Omit<SectionProps, 'actions'>) => {
  const isOpen = state.list.folds[section.key] === true

  const takeBack = (entry: PanelEntry) => {
    if (entry.kind === 'thread') {
      void (entry.thread.state === 'removed'
        ? props.acts.remove(entry.thread)
        : props.acts.settle(entry.thread))
    } else if (entry.kind === 'remark') {
      void props.acts.remark(entry.remark, 'restore')
    }
  }

  return (
    <section>
      <div className='mx-3.5 mt-3 mb-1 h-px bg-border max-md:mx-5' />
      <FoldRow
        count={section.entries.length}
        isOpen={isOpen}
        onToggle={() => {
          toggleFold(state, section.key)
        }}
        title={section.title}
      />
      <RoomPanel isOpen={isOpen}>
        {section.entries.map((entry) => (
          <div className='px-1.5' key={getEntryKey(entry)}>
            <button
              className='grid w-full animate-enter gap-0.5 rounded-lg px-2 py-1.5 text-start hover:bg-row-hover'
              onClick={() => {
                takeBack(entry)
              }}
              type='button'
            >
              <span className='flex items-center gap-1.5 text-xs text-subtle'>
                <span className='truncate font-mono'>{getEntryWhere(entry).label}</span>
                <span className='ms-auto shrink-0'>
                  {section.key === 'settled' ? 'Reopen' : 'Restore'}
                </span>
              </span>
              <span className='line-clamp-1 text-ui wrap-anywhere text-subtle'>
                {getEntryText(entry)}
              </span>
            </button>
          </div>
        ))}
      </RoomPanel>
    </section>
  )
}

export { FoldedSection, Section }
