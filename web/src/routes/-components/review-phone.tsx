import {
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleCheck,
  FolderOpen,
  MessageSquarePlus,
  MessagesSquare,
  Search,
} from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'

import { useToast } from '@/components/ui/toast'
import type { useReviewListener } from '@/hooks/use-review-listener'
import type { RenderedReview, RenderedReviewFile } from '@/lib/view-types'

import { getPhoneView } from './review-state'
import type { PhoneView, ReviewState } from './review-state'
import { placePill } from './use-phone-bar'
import type { useReviewPane } from './use-review-pane'

type ListenerModel = ReturnType<typeof useReviewListener>

/** What the phone's header, bar and "More" sheet need from the pane. */
interface PhoneProps {
  block: RenderedReview
  state: ReviewState
  file: RenderedReviewFile | undefined
  position: number
  total: number
  /** How many files adiff counts to review. */
  reviewTotal: number
  reviewedCount: number
  isReviewed: boolean
  hasLayers: boolean
  hasPull: boolean
  draftCount: number
  /** The questions waiting on the reader, or on somebody else's pull request the remarks to decide. */
  waitingCount: number
  /** The first file not reviewed yet, from the selected one on, if any. */
  nextUnreviewed: string | null
  isBarHidden: boolean
  listener: ListenerModel
  /** The layers, their files and what is read, for the phone's "All layers" sheet. */
  model: ReturnType<typeof useReviewPane>['model']
  onPickLayer: (key: string) => void
  /** Does what a key does, as the keyboard would. */
  handlePress: (key: string) => void
  onOpen: (path: string) => void
  /** The screen the header's back button goes to, the one history holds behind; null under a sheet. */
  backTo: PhoneView | null
  onBack: () => void
  onMore: () => void
}

const BAR_CIRCLE =
  'grid size-12 shrink-0 place-items-center rounded-full text-foreground glass press disabled:opacity-40'

const CircleButton = ({
  label,
  isDisabled = false,
  onClick,
  children,
}: {
  label: string
  isDisabled?: boolean
  onClick: () => void
  children: ReactNode
}) => (
  <button
    aria-label={label}
    className={BAR_CIRCLE}
    disabled={isDisabled}
    onClick={onClick}
    type='button'
  >
    {children}
  </button>
)

const Tab = ({
  icon: Icon,
  label,
  isCurrent,
  badge = 0,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  isCurrent: boolean
  badge?: number
  onClick: () => void
}) => (
  <button
    aria-current={isCurrent ? 'page' : undefined}
    className='phone-tab press'
    onClick={onClick}
    type='button'
  >
    <Icon className='size-5 shrink-0' />
    {label}
    {badge > 0 ? (
      <span
        aria-label={`${String(badge)} waiting on you`}
        className='grid h-4.5 min-w-4.5 place-items-center rounded-full bg-accent px-1.25 text-2xs font-semibold text-accent-foreground tabular-nums'
      >
        {badge}
      </span>
    ) : null}
  </button>
)

/** The diff's bar: the previous file, mark this one reviewed, comment, the next file. */
const DiffBar = ({ props }: { props: PhoneProps }) => {
  const toast = useToast()
  const hasSelection = props.state.anchor !== null

  return (
    <>
      <CircleButton
        isDisabled={props.position <= 1}
        label='Previous file'
        onClick={() => {
          props.handlePress('[')
        }}
      >
        <ChevronLeft className='size-5.5' />
      </CircleButton>
      <div className='bar-capsule flex h-12 min-w-0 flex-1 items-center justify-center gap-0.5 rounded-full px-1 glass'>
        <button
          aria-pressed={props.isReviewed}
          className='phone-tab press aria-pressed:text-foreground'
          onClick={() => {
            props.handlePress('m')
          }}
          type='button'
        >
          <span className='relative grid size-5 shrink-0 place-items-center'>
            <Circle
              className='absolute size-5 icon-swap'
              data-off={props.isReviewed ? '' : undefined}
            />
            <CircleCheck
              className='absolute size-5 icon-swap text-success'
              data-off={props.isReviewed ? undefined : ''}
            />
          </span>
          <span className='bar-word'>Reviewed</span>
        </button>
        <span aria-hidden className='h-5 w-px shrink-0 bg-foreground/12' />
        {/* Always lit: with no line picked it says how to pick one, instead of looking broken. */}
        <button
          className='phone-tab press text-foreground'
          onClick={() => {
            if (hasSelection) {
              props.handlePress('c')
            } else {
              toast.add({ title: 'Tap a line number to pick the lines to comment on' })
            }
          }}
          type='button'
        >
          <MessageSquarePlus className='size-5 shrink-0' />
          <span className='bar-word'>Comment</span>
        </button>
      </div>
      <CircleButton
        isDisabled={props.position >= props.total}
        label='Next file'
        onClick={() => {
          props.handlePress(']')
        }}
      >
        <ChevronRight className='size-5.5' />
      </CircleButton>
    </>
  )
}

/** The file list's and the panel's bar: the two screens as tabs, and search on its own. */
const NavBar = ({ props }: { props: PhoneProps }) => {
  const isPanel = props.state.isPanelOpen

  return (
    <>
      <nav
        aria-label='Sections'
        className='tab-pill flex h-12 items-center gap-0.5 rounded-full px-1 glass'
        ref={placePill(isPanel)}
      >
        <Tab
          icon={FolderOpen}
          isCurrent={!isPanel}
          label='Files'
          onClick={() => {
            if (isPanel) {
              props.handlePress('a')
            }
          }}
        />
        <Tab
          badge={props.waitingCount}
          icon={MessagesSquare}
          isCurrent={isPanel}
          label='Review'
          onClick={() => {
            if (!isPanel) {
              props.handlePress('a')
            }
          }}
        />
      </nav>
      <span className='flex-1' />
      <CircleButton
        label='Search the branch'
        onClick={() => {
          props.handlePress('/')
        }}
      >
        <Search className='size-5' />
      </CircleButton>
    </>
  )
}

/** The phone's floating bar, in place of the key hints: the actions of the screen shown. */
const PhoneBar = (props: PhoneProps) => (
  <div
    className='phone-bar md:hidden'
    data-hidden={props.isBarHidden || props.state.dialog !== null ? '' : undefined}
  >
    {getPhoneView(props.state) === 'diff' ? <DiffBar props={props} /> : <NavBar props={props} />}
  </div>
)

export { PhoneBar }
export { usePhone } from './use-phone'
export { usePhoneFailures } from '@/hooks/use-failure-toasts'
export type { PhoneProps }
