import type { ReactNode } from 'react'

import { KeyTip } from '@/components/icon-button'
import type { Headline as HeadlineSaid } from '@/lib/panel-headline'
import {
  FULL_SECTIONS,
  getEntryAt,
  getEntryKey,
  getEntryText,
  getEntryWhere,
  isEntryNew,
} from '@/lib/review-panel'
import type { PanelEntry, PanelSection } from '@/lib/review-panel'
import { isHandled } from '@/lib/threads-first'
import { cn } from '@/lib/utils'

import { STAND_TONES, StandGlyph } from './stand-mark'
import { CARD_WORDS } from './thread-head'
import { Ago } from './thread-parts'

const Button = ({
  label,
  hint,
  isFilled = false,
  onClick: handleClick,
}: {
  label: string
  hint?: string
  isFilled?: boolean
  onClick: () => void
}) => {
  const button = (
    <button
      className={cn(
        'inline-flex h-7 shrink-0 press items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium max-md:h-11 max-md:rounded-full max-md:px-4 max-md:text-sm',
        isFilled
          ? 'border-accent bg-accent text-accent-foreground'
          : 'border-border bg-background hover:bg-row-hover',
      )}
      onClick={handleClick}
      type='button'
    >
      {label}
    </button>
  )

  return hint === undefined ? button : <KeyTip keys={[hint]}>{button}</KeyTip>
}

/** How many of a thread's messages are new to you, as adiff counts them. */
const NewChip = ({ entry }: { entry: PanelEntry }) =>
  entry.kind === 'thread' && entry.thread.unread > 0 ? (
    <span className='shrink-0 rounded-full bg-accent/22 px-1.5 font-sans text-2xs/4 font-medium text-claude tabular-nums max-md:text-xs/4.5'>
      {`${String(entry.thread.unread)} new`}
    </span>
  ) : null

/** Where a row sits: a file and its lines in mono, the reading order and a remark's author in words. */
const RowWhere = ({ entry }: { entry: PanelEntry }) => {
  const where = getEntryWhere(entry)
  const at = getEntryAt(entry)

  return (
    <span className='flex min-w-0 items-center gap-1.5 text-xs/4.5 text-subtle max-md:text-sm/5'>
      <span className={cn('truncate', where.file === '' ? '' : 'font-mono')} title={where.file}>
        {entry.kind === 'remark' ? `${entry.remark.by} · ` : ''}
        {where.label}
      </span>
      <NewChip entry={entry} />
      {at === null ? null : (
        <span className='ms-auto shrink-0 tabular-nums'>
          <Ago at={at} />
        </span>
      )}
    </span>
  )
}

/** The mark a thread the branch moved past keeps, since that section holds threads in any state. */
const Dot = ({ entry }: { entry: PanelEntry }) =>
  entry.kind === 'thread' ? (
    <span
      className={cn('grid h-4.5 w-4 shrink-0 place-items-center', STAND_TONES[entry.thread.stand])}
    >
      <StandGlyph stand={entry.thread.stand} />
    </span>
  ) : null

interface RowProps {
  entry: PanelEntry
  sectionKey: string
  isOn: boolean
  onPick: () => void
  /**
   * Icons that act on the row, over its right edge while it is hovered or focused, and always on a
   * touch screen. A phone has them in the thread's sheet.
   */
  tools?: ReactNode
}

/**
 * A row reads where it is, then the newest message: two lines in the sections that need you, one
 * elsewhere. Unread reads in the text colour, read in grey; nothing is bold.
 */
const Row = ({ entry, sectionKey, isOn, onPick: handlePick, tools }: RowProps) => {
  const isFull = FULL_SECTIONS.has(sectionKey)

  return (
    <div className='group/row relative px-1.5' data-panel-row>
      <button
        className={cn(
          'flex w-full animate-enter gap-2 rounded-lg px-2 pt-2 pb-2.5 text-start transition-colors duration-150 max-md:px-3',
          isOn ? 'bg-line-selected' : 'group-hover/row:bg-row-hover',
          isFull ? 'max-md:min-h-20' : 'max-md:min-h-14',
        )}
        data-panel-entry={getEntryKey(entry)}
        onClick={handlePick}
        type='button'
      >
        {sectionKey === 'movedOn' ? <Dot entry={entry} /> : null}
        <span className='grid min-w-0 flex-1 gap-0.5'>
          <RowWhere entry={entry} />
          <span
            className={cn(
              'text-ui wrap-anywhere transition-colors duration-300 max-md:text-base/6',
              isFull ? 'line-clamp-2' : 'line-clamp-1',
              isEntryNew(entry) ? 'text-foreground' : 'text-subtle',
            )}
          >
            {getEntryText(entry)}
          </span>
        </span>
      </button>
      {tools === undefined ? null : (
        <div
          className={cn(
            'panel-actions absolute inset-e-3 top-1 flex items-center gap-0.5 rounded-md max-md:hidden',
            isOn ? 'bg-line-selected' : 'bg-row-hover',
          )}
        >
          {tools}
        </div>
      )}
    </div>
  )
}

/** A section named for where its threads stand reads in that state's colour, as the gutter's marks do. */
const SECTION_TONES: Readonly<Record<string, string>> = {
  asked: 'text-stand-asked',
  answered: 'text-stand-answered',
  filed: 'text-stand-filed',
  with: 'text-stand-waiting',
}

const SectionHead = ({
  section,
  count = section.entries.length,
  children,
}: {
  section: PanelSection
  /** How many the section counts; the threads view counts only what is left in it. */
  count?: number
  children?: ReactNode
}) => (
  <h3 className='m-0 px-3.5 pt-5 pb-1.5 text-xs/4.5 font-medium text-muted-foreground max-md:px-5 max-md:text-sm'>
    <span className={SECTION_TONES[section.key]}>{section.title}</span>
    <span className='ms-1.5 font-normal text-subtle tabular-nums'>{count}</span>
    {children}
  </h3>
)

/**
 * What a pile thread became once the reviewer handled it in the threads view, or null while it
 * still needs them.
 */
const getDoneWord = (entry: PanelEntry, pile: ReadonlyMap<string, string> | undefined) => {
  if (entry.kind !== 'thread' || pile?.has(entry.thread.id) !== true || !isHandled(entry.thread)) {
    return null
  }

  return CARD_WORDS[entry.thread.isSettled ? 'settled' : entry.thread.stand]
}

/**
 * A thread handled in the threads view keeps its place in the pile as one grey line, with what it
 * became, so nothing above the cursor moves.
 */
const DoneRow = ({
  entry,
  isOn,
  said,
  onPick: handlePick,
}: Omit<RowProps, 'sectionKey' | 'tools'> & { said: string }) => (
  <div className='px-1.5'>
    <button
      className={cn(
        'flex h-7.5 w-full items-center gap-2 rounded-lg px-2 text-start text-xs text-subtle',
        isOn ? 'bg-line-selected' : 'hover:bg-row-hover',
      )}
      data-panel-entry={getEntryKey(entry)}
      onClick={handlePick}
      type='button'
    >
      <Dot entry={entry} />
      <span className='min-w-0 flex-1 truncate font-mono'>{getEntryWhere(entry).label}</span>
      <span className='shrink-0'>{said}</span>
    </button>
  </div>
)

const Headline = ({ said }: { said: HeadlineSaid | null }) =>
  said === null ? null : (
    <div className='flex flex-wrap items-baseline gap-x-2 px-3.5 pt-3.5 pb-1 max-md:px-5 max-md:pt-4'>
      <b className='text-sm/5 font-semibold max-md:text-3xl/9 max-md:font-bold'>{said.title}</b>
      {said.rest === '' ? null : (
        <span className='text-xs text-subtle max-md:text-base'>{said.rest}</span>
      )}
    </div>
  )

const KEYS = [
  ['j k', 'move'],
  ['↵', 'open'],
  ['d', 'settle'],
  ['D', 'settle what is read'],
  ['X', 'remove'],
  ['esc', 'back to the diff'],
] as const

/** The panel's keys, shown only while ⌘ is held, floating over the top of the list so nothing moves. */
const PanelKeys = () => (
  <div className='absolute inset-x-2 top-1 z-10 key-hint flex-wrap gap-x-3 gap-y-1 rounded-md border border-border bg-popover px-3 py-2 text-xs text-muted-foreground shadow-md max-md:hidden'>
    {KEYS.map(([keys, said]) => (
      <span className='inline-flex items-center gap-1' key={said}>
        <kbd className='font-mono'>{keys}</kbd>
        {said}
      </span>
    ))}
  </div>
)

const EmptyPanel = () => (
  <div className='grid gap-1 px-4 py-7 text-ui text-muted-foreground'>
    <b className='text-sm font-semibold text-foreground'>No comments yet</b>
    <span className='max-md:hidden'>
      Select lines in the diff and press c to write one. Each comment you send lands here, under
      where it stands.
    </span>
    <span className='md:hidden'>
      Open a file, tap a line number to pick the line, then tap Comment. Each comment you send lands
      here, under where it stands.
    </span>
  </div>
)

export { Button, DoneRow, EmptyPanel, getDoneWord, Headline, PanelKeys, Row, SectionHead }
