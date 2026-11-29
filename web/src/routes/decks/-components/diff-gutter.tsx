import { SquareArrowOutUpRight } from 'lucide-react'
import { use } from 'react'
import type { MouseEvent } from 'react'

import { Hint } from '@/components/icon-button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getFolderNear, openInEditor } from '@/lib/editor-link'
import type { RowMark } from '@/lib/thread-stand'
import { cn } from '@/lib/utils'
import type { QuietMark, RenderedRow } from '@/lib/view-types'

import { SettledContext } from './settled-list'
import { StandGlyph, StandMark, STAND_TONES } from './stand-mark'

const SIGNS = { ctx: '', add: '+', del: '−', gap: '' } as const

const openOnModClick = (href: string) => (event: MouseEvent<HTMLElement>) => {
  event.preventDefault()

  if (event.metaKey || event.ctrlKey) {
    openInEditor(href, getFolderNear(event.currentTarget))
  }
}

const openOnClick = (href: string) => (event: MouseEvent<HTMLElement>) => {
  event.preventDefault()
  openInEditor(href, getFolderNear(event.currentTarget))
}

const LineNumber = ({ line, href }: { line: number | null; href: string | null }) =>
  href === null || line === null ? (
    (line ?? '')
  ) : (
    <a
      className='cursor-text'
      data-line-link
      draggable={false}
      href={href}
      onClick={openOnModClick(href)}
      tabIndex={-1}
      title='⌘-click to open in your editor'
    >
      {line}
    </a>
  )

const EditorLink = ({ href }: { href: string | null }) =>
  href === null ? null : (
    <a
      aria-label='Open this line in your editor (e)'
      className='absolute inset-0 grid place-items-center text-subtle opacity-0 transition duration-150 ease-out row-bg group-hover/row:opacity-100 hover:text-foreground focus-visible:opacity-100 max-md:hidden'
      data-editor-link
      href={href}
      onClick={openOnClick(href)}
      title='Open in editor (e)'
    >
      <SquareArrowOutUpRight className='size-3.5' />
    </a>
  )

const getSettledSaid = (settled: number) =>
  `${String(settled)} settled ${settled === 1 ? 'thread' : 'threads'} on this line`

/** A line only settled threads sit on: a check, with their count when there is more than one. */
const SettledMark = ({ settled, onOpen }: { settled: number; onOpen: (() => void) | null }) => {
  const said = getSettledSaid(settled)

  if (onOpen === null) {
    return <StandMark said={said} stand='settled' />
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            aria-label={`Open the ${said}`}
            className={cn('relative stand-slot press', STAND_TONES.settled)}
            data-settled-mark
            onClick={onOpen}
            type='button'
          />
        }
      >
        <StandGlyph stand='settled' />
        {settled > 1 ? (
          <span className='absolute -inset-e-1.5 -top-1 text-2xs font-medium tabular-nums'>
            {settled}
          </span>
        ) : null}
      </TooltipTrigger>
      <TooltipContent>{said}</TooltipContent>
    </Tooltip>
  )
}

/**
 * A run of lines another layer explains: the layer's number on its first line, named in full on
 * hover, and a hairline down the rest of the run.
 */
const QuietLead = ({ quiet }: { quiet: QuietMark }) => {
  if (quiet.place === 'mid' || quiet.place === 'end') {
    return (
      <span aria-hidden className='diff-quiet-slot'>
        <span className={cn('w-px flex-1 bg-input', quiet.place === 'end' && 'mb-1.5')} />
      </span>
    )
  }

  const label =
    quiet.layer === null
      ? quiet.title
      : `Layer ${String(quiet.layer)} explains these lines: ${quiet.title}`

  return (
    <span className={cn('diff-quiet-slot', quiet.place === 'one' && 'justify-center')}>
      <Hint label={label}>
        <span
          aria-label={label}
          className={cn('text-2xs text-subtle tabular-nums', quiet.place === 'top' && 'pt-0.5')}
          data-quiet-layer
        >
          {quiet.layer === null ? '·' : `L${String(quiet.layer)}`}
        </span>
      </Hint>
      {quiet.place === 'top' ? <span aria-hidden className='mt-1 w-px flex-1 bg-input' /> : null}
    </span>
  )
}

const LeadMark = ({ mark, onOpen }: { mark: RowMark | undefined; onOpen: (() => void) | null }) => {
  if (mark === undefined) {
    return null
  }

  return mark.stand === 'settled' ? (
    <SettledMark onOpen={onOpen} settled={mark.settled} />
  ) : (
    <StandMark stand={mark.stand} />
  )
}

/** A phone's mark is too small to tap, so the whole line number opens the settled threads. */
const NumberTarget = ({ settled, onOpen }: { settled: number; onOpen: (() => void) | null }) =>
  onOpen === null ? null : (
    <button
      aria-label={`Open the ${getSettledSaid(settled)}`}
      className='absolute inset-0 md:hidden'
      onClick={onOpen}
      type='button'
    />
  )

const Gutter = ({
  row,
  index,
  editorHref,
  mark,
}: {
  row: RenderedRow
  index: number
  editorHref: string | null
  mark: RowMark | undefined
}) => {
  const open = use(SettledContext)

  const onOpen =
    open === null || mark?.stand !== 'settled' || mark.settled === 0
      ? null
      : () => {
          open(index)
        }

  const settled = mark?.settled ?? 0

  return (
    <>
      <span
        className={cn(
          'diff-sticky diff-at-lead grid justify-items-center select-none',
          // The count beside a check reaches over the old line number's empty start.
          settled > 1 ? 'z-2' : 'z-1',
        )}
        data-row-lead
      >
        <LeadMark mark={mark} onOpen={onOpen} />
      </span>
      <span className='diff-sticky diff-at-old pe-2 text-end text-subtle tabular-nums select-none'>
        <LineNumber href={editorHref} line={row.old} />
        <NumberTarget onOpen={onOpen} settled={settled} />
      </span>
      <span className='diff-sticky diff-at-new pe-2 text-end text-subtle tabular-nums select-none'>
        <LineNumber href={editorHref} line={row.new} />
        <NumberTarget onOpen={onOpen} settled={settled} />
        {row.quiet === undefined ? null : <QuietLead quiet={row.quiet} />}
      </span>
      <span
        className={cn(
          'diff-sticky diff-at-sign text-center select-none',
          row.op === 'del' && 'text-sign-del',
          row.op === 'add' && 'text-sign-add',
        )}
      >
        {SIGNS[row.op]}
        <EditorLink href={editorHref} />
      </span>
    </>
  )
}

export { Gutter }
