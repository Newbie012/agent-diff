import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  ListFilter,
  Maximize2,
  X,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { IconButton, KeyTip } from '@/components/icon-button'
import { ProgressBar } from '@/components/progress-bar'
import { scrollShownToTop } from '@/lib/phone-panes'
import { SHORTCUTS } from '@/lib/shortcuts'
import type { RenderedReview } from '@/lib/view-types'

import type { PhoneProps } from './review-phone'
import { getPhoneView } from './review-state'

interface ReviewHeaderProps {
  children?: ReactNode
  block: RenderedReview
  pull: { number: number; url: string } | null
  onBase: () => void
  onKeys: () => void
  total: number
  reviewedCount: number
  isZoomed: boolean
  onToggleZoom: (() => void) | undefined
  /** The switch between the diff and the threads in the middle. */
  lead?: ReactNode
}

const SHORT_SHA = 7

/** A commit reads by its first 7 characters, as git shows it; a branch by its name. */
const shortBase = (label: string | undefined) => {
  if (label === undefined) {
    return 'its stacked parent'
  }

  return /^[\da-f]{40}$/u.test(label) ? label.slice(0, SHORT_SHA) : label
}

const Divider = () => <span aria-hidden className='h-4 w-px shrink-0 bg-border' />

/** How much of the branch is read, as a bar and in words. */
const ReviewProgress = ({ count, total }: { count: number; total: number }) => (
  <span className='inline-flex shrink-0 items-center gap-2 whitespace-nowrap tabular-nums'>
    <ProgressBar className='w-14' done={count} total={total} />
    {`${String(count)} of ${String(total)} reviewed`}
  </span>
)

/**
 * The review's header on a wide screen: the branch and what it is compared against on the left;
 * how much is read, who answers the review and the keys on the right. The file shown is named in
 * the diff's own header, so it is not repeated here.
 */
const ReviewHeader = ({
  children,
  block,
  pull,
  onBase,
  onKeys,
  total,
  reviewedCount,
  isZoomed,
  onToggleZoom,
  lead,
}: ReviewHeaderProps) => (
  <div className='flex h-11 min-w-0 items-center gap-3 bg-wash ps-4 pe-2.5 text-xs text-muted-foreground max-md:hidden'>
    <span className='truncate font-mono text-ui font-medium text-foreground'>{block.branch}</span>
    <button
      className='inline-flex shrink-0 press items-center gap-1 font-mono whitespace-nowrap text-subtle hover:text-foreground'
      onClick={onBase}
      title='Change what this branch is compared against (b)'
      type='button'
    >
      {`vs ${shortBase(block.base.label)}`}
      <ChevronDown aria-hidden className='size-3' />
    </button>
    {pull === null ? null : (
      <a
        className='shrink-0 press font-mono whitespace-nowrap text-subtle hover:text-foreground'
        href={pull.url}
        rel='noopener noreferrer'
        target='_blank'
        title='Open the pull request (p)'
      >
        {`#${String(pull.number)}`}
      </a>
    )}
    {lead}
    <span className='ms-auto' />
    <ReviewProgress count={reviewedCount} total={total} />
    {children === undefined ? null : (
      <>
        <Divider />
        {children}
      </>
    )}
    <Divider />
    <KeyTip keys={['?']} label='Every key' side='left'>
      <button
        className='inline-flex shrink-0 press items-center gap-1.5 whitespace-nowrap text-subtle hover:text-foreground'
        onClick={onKeys}
        type='button'
      >
        Keys
      </button>
    </KeyTip>
    {onToggleZoom === undefined ? null : (
      <IconButton
        label={isZoomed ? 'Close' : 'Zoom'}
        onClick={onToggleZoom}
        shortcut={isZoomed ? SHORTCUTS.close : SHORTCUTS.zoom}
        size='icon-sm'
      >
        {isZoomed ? <X /> : <Maximize2 />}
      </IconButton>
    )}
  </div>
)

const getName = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/** The folders nearest the file, which say most about it when the whole path does not fit. */
const NEAR_FOLDERS = 2

const getNearFolders = (folder: string) => {
  const parts = folder.split('/')

  return parts.length > NEAR_FOLDERS ? `…/${parts.slice(-NEAR_FOLDERS).join('/')}` : folder
}

const getFolder = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))

const HEAD_CIRCLE =
  'grid size-11 shrink-0 place-items-center rounded-full text-foreground glass press aria-pressed:bg-accent/28'

const MoreButton = ({ onMore }: { onMore: () => void }) => (
  <button aria-label='More actions' className={HEAD_CIRCLE} onClick={onMore} type='button'>
    <Ellipsis className='size-5.5' />
  </button>
)

/** A screen's title scrolls what it shows back to the top, as iOS's status bar does. */
const TopTitle = ({ className, children }: { className: string; children: ReactNode }) => (
  <button
    className={`min-w-0 flex-1 text-start ${className}`}
    onClick={scrollShownToTop}
    type='button'
  >
    {children}
  </button>
)

const BackButton = ({ label, onBack }: { label: string; onBack: () => void }) => (
  <button aria-label={label} className={HEAD_CIRCLE} onClick={onBack} type='button'>
    <ChevronLeft className='size-5.5' />
  </button>
)

/** The file list's header: the branch, how much is read, where to go next, and the base. */
/** Where the open file sits: in its layer when layers are shown, else in the whole branch. */
const getPlace = (props: PhoneProps) => {
  const group = props.state.isLayered
    ? props.model.groups.find(
        (each) => props.file !== undefined && each.all.includes(props.file.path),
      )
    : undefined

  return group === undefined || props.file === undefined
    ? `${String(props.position)} of ${String(props.total)}`
    : `${String(group.all.indexOf(props.file.path) + 1)} of ${String(group.all.length)} in layer ${group.address}`
}

const PhoneFilesHead = (props: PhoneProps) => (
  <div className='grid grid-cols-1 gap-2.5 bg-background px-4 py-3 md:hidden'>
    <div className='flex items-center gap-2'>
      <TopTitle className='truncate font-mono text-lg/6 font-semibold'>
        {props.block.branch}
      </TopTitle>
      <button
        aria-label={props.state.isHidingReviewed ? 'Show read files' : 'Hide read files'}
        aria-pressed={props.state.isHidingReviewed}
        className={HEAD_CIRCLE}
        onClick={() => {
          props.handlePress('f')
        }}
        type='button'
      >
        <ListFilter className='size-5' />
      </button>
      <MoreButton onMore={props.onMore} />
    </div>
    {/* With layers shown, the rail's map strip is the progress; the base is a tap away in ⋯. */}
    {props.state.isLayered ? null : (
      <ProgressBar className='h-1 w-full' done={props.reviewedCount} total={props.reviewTotal} />
    )}
    <div className='flex min-h-6 items-center justify-between gap-2'>
      <span className='text-ui text-muted-foreground tabular-nums'>
        {`${String(props.reviewedCount)} of ${String(props.reviewTotal)} reviewed`}
      </span>
      {props.nextUnreviewed === null ? null : (
        <button
          className='-my-2.5 -me-1 inline-flex min-h-11 press items-center gap-0.5 px-1 text-ui font-medium text-claude'
          onClick={() => {
            if (props.nextUnreviewed !== null) {
              props.onOpen(props.nextUnreviewed)
            }
          }}
          type='button'
        >
          Next unreviewed
          <ChevronRight aria-hidden className='size-4' strokeWidth={2.25} />
        </button>
      )}
    </div>
    <span className={props.state.isLayered ? 'hidden' : undefined}>
      <button
        className='inline-flex h-8 press items-center gap-1.5 rounded-full bg-secondary px-3 font-mono text-xs text-muted-foreground'
        onClick={() => {
          props.handlePress('b')
        }}
        type='button'
      >
        {`vs ${shortBase(props.block.base.label)}`}
        <ChevronDown aria-hidden className='size-3.5' />
      </button>
    </span>
  </div>
)

/** The phone's header: what is shown, the way back, and every other action. */
const PhoneNav = (props: PhoneProps) => {
  const view = getPhoneView(props.state)

  if (view === 'files') {
    return <PhoneFilesHead {...props} />
  }

  const folder = props.file === undefined ? '' : getFolder(props.file.path)

  return (
    <div className='flex items-center gap-2.5 bg-background px-3 pt-3 pb-2.5 md:hidden'>
      <BackButton
        label={view === 'panel' ? 'Close the review panel' : 'Back to the files'}
        onBack={props.onBack}
      />
      {view === 'diff' && props.file !== undefined ? (
        <TopTitle className='grid gap-0.5'>
          <span className='truncate font-mono text-base/5 font-semibold'>
            {getName(props.file.path)}
          </span>
          <span className='truncate font-mono text-xs text-muted-foreground tabular-nums'>
            {[folder === '' ? '' : getNearFolders(folder), getPlace(props)]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </TopTitle>
      ) : (
        <TopTitle className='truncate text-lg font-semibold'>Review</TopTitle>
      )}
      <MoreButton onMore={props.onMore} />
    </div>
  )
}

export { PhoneNav, ReviewHeader }
