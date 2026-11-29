import { Check, ChevronRight, Folder } from 'lucide-react'

import { getFileNotes } from '@/lib/layer-prose'
import { fileKey, getFolder, getName, shortenFolder } from '@/lib/review-tree'
import type { LayerGroup } from '@/lib/review-tree'
import { getMarkSaid, getPartMark } from '@/lib/thread-stand'
import { cn } from '@/lib/utils'
import type { RenderedReview, RenderedReviewFile, ReviewLayer } from '@/lib/view-types'

import { NoteGlyph } from './layer-note'
import { shortCount } from './line-counts'
import { SinceMark, StatusMark } from './review-tree-marks'
import { STAND_TONES, StandMark } from './stand-mark'

type LayerPart = ReviewLayer['parts'][number]

const TAIL = 12

interface LayerSize {
  count: number
  read: number
  added: number
  removed: number
  isDone: boolean
}

/** The line counts and whether the layer is read come from adiff, which counts each layer's own
 * spans; only the read count leans on marks still on their way. */
const getLayerSize = (
  group: LayerGroup,
  layer: ReviewLayer | undefined,
  isReadIn: (layer: number, path: string) => boolean,
): LayerSize => ({
  count: group.all.length,
  read: group.all.filter((path) => isReadIn(group.index, path)).length,
  added: layer?.added ?? 0,
  removed: layer?.removed ?? 0,
  isDone: layer?.isDone ?? false,
})

/** `21 files · +4.2k −74`, the change in green and red as the diff shows it. */
const SizeSaid = ({ size }: { size: LayerSize }) => (
  <span className='text-xs/4 text-subtle tabular-nums'>
    {`${String(size.count)} ${size.count === 1 ? 'file' : 'files'}`}
    {size.count === 0 ? null : (
      <>
        {' · '}
        <span className='text-sign-add'>{`+${shortCount(size.added)}`}</span>
        {size.removed === 0 ? null : (
          <span className='text-sign-del'>{` −${shortCount(size.removed)}`}</span>
        )}
      </>
    )}
  </span>
)

interface RowProps {
  group: LayerGroup
  layer: ReviewLayer
  size: LayerSize
  isOpen: boolean
  isCursor: boolean
  onPick: () => void
  register: (key: string) => (node: HTMLElement | null) => void
}

const getMark = ({ group, layer, size }: Pick<RowProps, 'group' | 'layer' | 'size'>) => {
  if (size.isDone) {
    return (
      <Check
        aria-label='read'
        className='size-3 text-success in-aria-expanded:max-md:text-accent-foreground'
        strokeWidth={3}
      />
    )
  }

  return layer.isRemainder ? '·' : String(group.index + 1)
}

/** A layer's own row: its number and title, then its size, the loudest open comment and how much
 * is read. */
const LayerRow = (props: RowProps) => {
  const { layer, size, isOpen, isCursor } = props
  const threads = layer
  const { isDone } = size

  return (
    <button
      aria-expanded={isOpen}
      data-pinned={isOpen ? '' : undefined}
      className={cn(
        'flex min-w-0 items-start gap-2 rounded-lg py-1.5 text-start hover:bg-row-hover',
        'w-full px-2',
        /* The open layer pins under the map strip while its files scroll under it, and lets go
           when they end: a card at rest, a full-width band once stuck. */
        isOpen &&
          'sticky top-12 z-2 bg-secondary hover:bg-secondary data-stuck:bleed data-stuck:rounded-none data-stuck:shadow-pinned',
        // The keyboard's place moves at once; only the pointer's hover eases.
        isCursor && 'tree-cursor bg-secondary transition-none hover:bg-secondary',
      )}
      data-open-row={isOpen ? '' : undefined}
      onClick={props.onPick}
      ref={props.register(props.group.key)}
      title={layer.title}
      type='button'
    >
      <span
        className={cn(
          'grid h-5 w-4.5 shrink-0 place-items-center font-mono text-xs text-subtle tabular-nums',
          // A phone marks the open layer with a filled badge, as its grouped lists do.
          isOpen &&
            'max-md:size-6 max-md:rounded-full max-md:bg-accent max-md:text-accent-foreground',
        )}
      >
        {getMark(props)}
      </span>
      <span className='grid min-w-0 flex-1 gap-px'>
        <span
          className={cn(
            'text-ui wrap-break-word',
            isOpen && 'max-md:text-base max-md:font-semibold',
            isOpen || (!isDone && isCursor)
              ? 'font-medium text-foreground'
              : 'text-muted-foreground',
            isDone && !isOpen && 'text-subtle',
          )}
        >
          {layer.title}
        </span>
        {/* The read count shares the size line, so the title has the row's whole width. */}
        <span className='flex items-center gap-1.5'>
          <span className='flex-1'>
            <SizeSaid size={size} />
          </span>
          {threads.open > 0 ? (
            <span className='inline-flex items-center gap-0.5'>
              <StandMark said={getMarkSaid(threads)} stand={threads.stand} />
              <span
                aria-hidden
                className={cn('font-mono text-xs tabular-nums', STAND_TONES[threads.stand])}
              >
                {threads.open}
              </span>
            </span>
          ) : null}
          <span className='font-mono text-xs text-subtle tabular-nums'>
            {size.count === 0 ? '—' : `${String(size.read)}/${String(size.count)}`}
          </span>
          <ChevronRight aria-hidden className='size-3 turn text-subtle' />
        </span>
      </span>
    </button>
  )
}

interface FilesProps {
  group: LayerGroup
  block: RenderedReview
  files: ReadonlyMap<string, RenderedReviewFile>
  cursor: string
  isReadIn: (layer: number, path: string) => boolean
  onPickFile: (key: string, path: string) => void
  register: (key: string) => (node: HTMLElement | null) => void
}

/** A name that cuts in the middle, so the end that tells siblings apart stays. */
const FileName = ({ name }: { name: string }) =>
  name.length <= TAIL ? (
    <span className='name-fit'>{name}</span>
  ) : (
    <span className='name-fit'>
      <span className='name-head'>{name.slice(0, -TAIL)}</span>
      <span className='shrink-0'>{name.slice(-TAIL)}</span>
    </span>
  )

/**
 * What a file adds to read in this layer: its part's lines. A part with no changes adds nothing to
 * read, so it shows what kind of file it is (a move, say) rather than "+0".
 */
const RowSize = ({
  file,
  part,
}: {
  file: RenderedReviewFile | undefined
  part: LayerPart | undefined
}) =>
  file !== undefined && (part?.added ?? 0) === 0 && (part?.removed ?? 0) === 0 ? (
    <StatusMark file={file} />
  ) : (
    <span className='shrink-0 text-sign-add tabular-nums'>{`+${shortCount(part?.added ?? 0)}`}</span>
  )

const FileRow = ({ path, props }: { path: string; props: FilesProps }) => {
  const key = fileKey(props.group.index, path)
  const isRead = props.isReadIn(props.group.index, path)
  const layer = props.block.layers[props.group.index]
  const threads = getPartMark(layer, path)
  const file = props.files.get(path)
  const since = isRead ? undefined : props.block.since.find((one) => one.path === path)
  const hasNote = layer !== undefined && getFileNotes(layer, path).length > 0

  return (
    <li>
      <button
        aria-current={props.cursor === key ? 'true' : undefined}
        aria-label={isRead ? `${getName(path)}, read` : undefined}
        className={cn(
          'relative flex h-6 w-full min-w-0 items-center gap-1.5 rounded-md ps-7 pe-2 text-start font-mono text-xs hover:bg-row-hover max-md:h-11 max-md:text-sm',
          isRead ? 'text-muted-foreground' : 'text-foreground',
          props.cursor === key && 'tree-cursor bg-secondary transition-none hover:bg-secondary',
        )}
        onClick={() => {
          props.onPickFile(key, path)
        }}
        ref={props.register(key)}
        title={path}
        type='button'
      >
        {threads.open > 0 ? (
          <span className='absolute inset-s-2.5 top-1/2 -translate-y-1/2'>
            <StandMark said={getMarkSaid(threads)} stand={threads.stand} />
          </span>
        ) : null}
        <FileName name={getName(path)} />
        {hasNote ? <NoteGlyph className='size-3.5 shrink-0 text-subtle' /> : null}
        {isRead ? (
          <Check aria-hidden className='size-3 shrink-0 text-success' strokeWidth={3} />
        ) : null}
        {since === undefined ? null : <SinceMark since={since} />}
        {isRead || since !== undefined ? null : (
          <RowSize file={file} part={layer?.parts.find((one) => one.path === path)} />
        )}
      </button>
    </li>
  )
}

/** An open layer's files, under the folder each sits in. */
const LayerFiles = (props: FilesProps) => {
  const rows = props.group.files.map((path, at) => ({
    path,
    folder: getFolder(path),
    isNewFolder: at === 0 || getFolder(props.group.files[at - 1] ?? '') !== getFolder(path),
  }))

  return (
    <ul className='m-0 list-none ps-1.5 pt-1 pb-1.5 max-md:mx-1 max-md:mt-2 max-md:mb-3 max-md:more-group max-md:py-1 max-md:ps-0'>
      {rows.map(({ path, folder, isNewFolder }) => (
        <div className='contents' key={path}>
          {isNewFolder && folder !== '' ? (
            <li
              className='flex items-center gap-1.5 ps-4 pt-2 pb-0.5 font-mono text-2xs text-subtle'
              title={`${folder}/`}
            >
              <Folder aria-hidden className='size-3 shrink-0' />
              <span className='truncate'>{shortenFolder(folder)}</span>
            </li>
          ) : null}
          <FileRow path={path} props={props} />
        </div>
      ))}
    </ul>
  )
}

export { getLayerSize, LayerFiles, LayerRow, SizeSaid }
export type { LayerSize }
