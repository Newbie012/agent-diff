import { MessageSquare, Play } from 'lucide-react'
import { useState } from 'react'

import type { Comment, LiveState } from '@/lib/live-schema'
import { parseRecordingTitle } from '@/lib/recording-title'
import type { RecordingTitle } from '@/lib/recording-title'
import type { RenderedRecording } from '@/lib/view-types'

import { toDeckSrc } from './markdown'
import { RecordingLightbox } from './recording-lightbox'

interface RecordingGridProps {
  deck: string
  point: string
  live: LiveState
  blocks: RenderedRecording[]
}

interface Entry {
  block: RenderedRecording
  index: number
  title: RecordingTitle
  comments: number
}

interface Group {
  when: string | null
  entries: Entry[]
}

interface ThumbProps {
  deck: string
  entry: Entry
  isGrouped: boolean
  onOpen: (index: number) => void
}

const SECONDS_PER_MINUTE = 60
const PAD = 2

const formatSeconds = (seconds: number) => {
  const whole = Math.max(1, Math.floor(seconds))

  return `${String(Math.floor(whole / SECONDS_PER_MINUTE))}:${String(whole % SECONDS_PER_MINUTE).padStart(PAD, '0')}`
}

const isOnSource = (comment: Comment, block: RenderedRecording) => {
  const first = block.source?.start ?? 0
  const last = first + (block.source?.rows.length ?? 0) - 1
  const line = comment.start ?? first - 1

  return (
    (comment.media ?? null) === null && comment.path === block.file && line >= first && line <= last
  )
}

const countComments = (live: LiveState, point: string, block: RenderedRecording) =>
  live.comments.filter(
    (comment) =>
      comment.parent === null &&
      comment.point === point &&
      comment.resolved !== true &&
      (comment.media === block.video || isOnSource(comment, block)),
  ).length

const isSameWhen = (left: Entry | undefined, right: Entry) =>
  right.title.whenLine !== null && left?.title.whenLine === right.title.whenLine

const toGroups = (entries: Entry[]) => {
  const groups: Group[] = []

  for (const entry of entries) {
    const last = groups.at(-1)

    if (last !== undefined && isSameWhen(last.entries.at(-1), entry)) {
      last.entries.push(entry)
    } else {
      groups.push({ when: entry.title.whenLine, entries: [entry] })
    }
  }

  return groups
}

const toSections = (entries: Entry[]) => {
  const sections: Group[] = []

  for (const group of toGroups(entries)) {
    const last = sections.at(-1)

    if (group.entries.length > 1) {
      sections.push(group)
    } else if (last?.when === null) {
      last.entries.push(...group.entries)
    } else {
      sections.push({ when: null, entries: group.entries })
    }
  }

  return sections
}

const Poster = ({ deck, block }: { deck: string; block: RenderedRecording }) => (
  <span className='relative block aspect-16/10 overflow-hidden rounded-md border border-border bg-wash hover-outline-group'>
    {block.poster === undefined ? null : (
      <img
        alt=''
        className='block size-full object-cover'
        decoding='async'
        loading='lazy'
        src={toDeckSrc(deck, block.poster)}
      />
    )}
    <span
      aria-hidden
      className='absolute inset-0 grid place-items-center opacity-80 transition-opacity duration-150 ease-out group-hover:opacity-100 group-focus-visible:opacity-100'
    >
      <span className='grid size-9 place-items-center rounded-full border border-border bg-overlay text-foreground'>
        <Play className='size-3.5 translate-x-px fill-current' />
      </span>
    </span>
    {block.seconds === null ? null : (
      <span className='absolute inset-e-1.5 bottom-1.5 rounded-sm bg-overlay px-1.5 font-mono text-xs/5 text-foreground tabular-nums'>
        {formatSeconds(block.seconds)}
      </span>
    )}
  </span>
)

const Thumb = ({ deck, entry, isGrouped, onOpen: handleOpen }: ThumbProps) => {
  const { block, title, comments } = entry
  const commentLabel = `${String(comments)} ${comments === 1 ? 'comment' : 'comments'}`

  return (
    <li className='min-w-0'>
      <button
        aria-label={`Play ${block.title}${comments === 0 ? '' : `, ${commentLabel}`}`}
        className='group grid w-full gap-2 rounded-md text-start outline-none'
        data-recording-thumb
        onClick={() => {
          handleOpen(entry.index)
        }}
        type='button'
      >
        <Poster block={block} deck={deck} />
        <span className='grid gap-0.5 px-0.5'>
          {isGrouped || title.whenLine === null ? null : (
            <span className='line-clamp-2 text-xs/4 text-muted-foreground'>{title.whenLine}</span>
          )}
          <span className='line-clamp-3 text-sm/5 text-foreground'>{title.thenLine}</span>
          {comments === 0 ? null : (
            <span className='flex items-center gap-1 pt-0.5 text-xs text-subtle tabular-nums'>
              <MessageSquare aria-hidden className='size-3' />
              {comments}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}

const ThumbList = ({
  deck,
  entries,
  isGrouped,
  onOpen,
}: {
  deck: string
  entries: Entry[]
  isGrouped: boolean
  onOpen: (index: number) => void
}) => (
  <ul className='m-0 grid list-none grid-cols-1 gap-x-4 gap-y-5 p-0 @sm:grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-4'>
    {entries.map((entry) => (
      <Thumb
        deck={deck}
        entry={entry}
        isGrouped={isGrouped}
        key={entry.block.video}
        onOpen={onOpen}
      />
    ))}
  </ul>
)

const getSpecs = (blocks: RenderedRecording[]) =>
  [...new Set(blocks.map((block) => block.spec))].join(' · ')

const getPulls = (blocks: RenderedRecording[]) =>
  [...new Set(blocks.map((block) => block.pr))].join(' · ')

const RecordingGrid = ({ deck, point, live, blocks }: RecordingGridProps) => {
  const [open, setOpen] = useState<number | null>(null)

  const entries = blocks.map((block, index) => ({
    block,
    index,
    title: parseRecordingTitle(block.title),
    comments: countComments(live, point, block),
  }))

  return (
    <section
      aria-label='Recordings'
      className='@container grid grid-cols-1 rounded-md border border-border'
      data-recording-grid
    >
      <header className='flex min-w-0 items-center gap-2 border-b border-border bg-wash px-3 py-2'>
        <span className='text-sm text-foreground'>Recordings</span>
        <span className='rounded-full bg-secondary px-1.5 text-xs/5 text-muted-foreground tabular-nums'>
          {blocks.length}
        </span>
        <span className='ms-auto min-w-0 truncate font-mono text-xs text-muted-foreground'>
          {`${getSpecs(blocks)} · ${getPulls(blocks)}`}
        </span>
      </header>
      <div className='grid gap-5 p-3'>
        {toSections(entries).map((section) => (
          <div className='grid gap-2.5' key={section.entries[0]?.block.video}>
            {section.when === null ? null : (
              <h3 className='m-0 text-xs font-medium text-muted-foreground'>{section.when}</h3>
            )}
            <ThumbList
              deck={deck}
              entries={section.entries}
              isGrouped={section.when !== null}
              onOpen={setOpen}
            />
          </div>
        ))}
      </div>
      {open === null ? null : (
        <RecordingLightbox
          blocks={blocks}
          deck={deck}
          index={open}
          live={live}
          onClose={() => {
            setOpen(null)
          }}
          onIndex={setOpen}
          point={point}
        />
      )}
    </section>
  )
}

export { RecordingGrid }
