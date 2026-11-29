import {
  ArrowDownToLine,
  Check,
  ArrowUpToLine,
  CheckCheck,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ChevronUp,
  CircleCheck,
  EyeOff,
  FileText,
  GitCompare,
  GitPullRequest,
  Keyboard,
  Layers,
  Layers2,
  ListOrdered,
  MessagesSquare,
  Pin,
  Search,
  Send,
  TextAlignStart,
  TextSelect,
  WrapText,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { getLayerAt } from '@/lib/review-tree'
import { getMarkSaid, NO_MARK } from '@/lib/thread-stand'

import { getLayerSize, SizeSaid } from './review-layer-card'
import { useAgentActions } from './review-more-agent'
import { CodeSizeRow, MoreGroup } from './review-more-rows'
import type { MoreAction } from './review-more-rows'
import type { PhoneProps } from './review-phone'
import { StandMark } from './stand-mark'

type KeyAction = (id: string, rest: Omit<MoreAction, 'id' | 'onPress'>) => MoreAction

interface GroupInput {
  props: PhoneProps
  key: KeyAction
  isScoped: boolean
  isNoted: boolean
  isOthersShown: boolean
}

const isDiff = (props: PhoneProps) => props.state.focus === 'diff' && props.file !== undefined

const SHORT_SHA = 7

const shortBase = (label: string | undefined) => {
  if (label === undefined) {
    return 'automatic'
  }

  return /^[\da-f]{40}$/u.test(label) ? label.slice(0, SHORT_SHA) : label
}

const getBranchGroup = ({ key, props }: GroupInput): MoreAction[] => [
  key('b', {
    icon: GitCompare,
    label: 'Compare against',
    value: shortBase(props.block.base.label),
  }),
  key('/', { icon: Search, label: 'Search the branch' }),
  key('p', {
    icon: GitPullRequest,
    label: 'Open the pull request',
    isShown: props.hasPull,
  }),
  key('L', {
    icon: ListOrdered,
    label: 'New reading order',
    note: 'Ask the agent to regroup the files into layers',
  }),
]

const getCommentsGroup = ({ key, props }: GroupInput): MoreAction[] => [
  key('a', { icon: MessagesSquare, label: 'Review panel' }),
  key('D', {
    icon: CheckCheck,
    label: 'Settle what is read',
    note: 'Close answered threads on files you reviewed',
  }),
  key('C', {
    icon: Send,
    label: `Send ${String(props.draftCount)} held notes`,
    note: 'Post them to the pull request as one review',
    isShown: props.draftCount > 0,
  }),
]

const getFilesGroup = ({ key, props }: GroupInput): MoreAction[] => [
  key('m', {
    icon: CircleCheck,
    label: 'Reviewed',
    isOn: props.isReviewed,
    isShown: props.file !== undefined,
  }),
  key('s', {
    icon: Layers,
    label: 'Group by layer',
    note: 'Read the files in the order the agent suggests',
    isOn: props.state.isLayered || props.state.wantsLayers,
  }),
  key('f', { icon: EyeOff, label: 'Hide read files', isOn: props.state.isHidingReviewed }),
]

const getMoveGroup = ({ key, props }: GroupInput): MoreAction[] => [
  key('}', { icon: ArrowDownToLine, label: 'Next change', isShown: isDiff(props) }),
  key('{', { icon: ArrowUpToLine, label: 'Previous change', isShown: isDiff(props) }),
  key('n', { icon: ChevronDown, label: 'Next comment', isShown: isDiff(props) }),
  key('N', { icon: ChevronUp, label: 'Previous comment', isShown: isDiff(props) }),
  key('V', {
    icon: TextSelect,
    label: 'Select the change',
    note: 'Pick every line of the change under the cursor',
    isShown: isDiff(props),
  }),
]

/** Layer notes and other layers' lines matter only while the files read by layers. */
const getLayerRows = ({ key, props, isNoted, isOthersShown }: GroupInput): MoreAction[] =>
  props.state.isLayered
    ? [
        key('I', {
          icon: TextAlignStart,
          label: 'Layer notes',
          note: "The layer's intro and each file's note over its code",
          isOn: isNoted,
        }),
        key('O', {
          icon: Layers2,
          label: 'Other layers',
          note: "Other layers' lines in place, quiet, rather than folded",
          isOn: isOthersShown,
        }),
      ]
    : []

const getDiffGroup = (input: GroupInput): MoreAction[] => {
  const { key, props, isScoped } = input

  return [
    key('w', { icon: WrapText, label: 'Wrap long lines', isOn: props.state.isWrapped }),
    key('+', {
      icon: ChevronsUpDown,
      label: 'More context',
      note: 'Show more unchanged lines around each change',
    }),
    key('-', { icon: ChevronsDownUp, label: 'Less context' }),
    key('F', { icon: FileText, label: 'Whole file', isOn: props.state.context === 'whole' }),
    key('S', {
      icon: Pin,
      label: 'Pin the scope',
      note: 'Keep the function you are in above the code',
      isOn: isScoped,
    }),
    ...getLayerRows(input),
  ]
}

const getSettingsGroup = ({ key }: GroupInput): MoreAction[] => [
  key('?', {
    icon: Keyboard,
    label: 'Theme, editor and keys',
    note: 'Warm, black or light; where lines open',
  }),
]

/**
 * Every action the keys give, as buttons, for a screen with no keyboard. Each runs its key, so
 * the sheet and the keyboard never differ.
 */
const MoreActions = ({
  props,
  onPress,
  footer,
}: {
  props: PhoneProps
  onPress: (key: string) => void
  footer?: ReactNode
}) => {
  const { isScoped, isNoted, isOthersShown } = useReviewPrefs()
  const agent = useAgentActions(props)

  const input: GroupInput = {
    props,
    isScoped,
    isNoted,
    isOthersShown,
    key: (id, rest) => ({
      id,
      ...rest,
      onPress: () => {
        onPress(id)
      },
    }),
  }

  return (
    <div className='grid gap-1 px-2 pb-10'>
      <MoreGroup actions={getBranchGroup(input)} title='Branch' />
      <MoreGroup actions={agent} title='Agent' />
      <MoreGroup actions={getCommentsGroup(input)} title='Comments' />
      <MoreGroup actions={getFilesGroup(input)} title='Files' />
      <MoreGroup actions={getMoveGroup(input)} title='Move' />
      <MoreGroup actions={getDiffGroup(input)} extra={<CodeSizeRow />} title='Diff' />
      <MoreGroup actions={getSettingsGroup(input)} title='Settings' />
      {footer}
    </div>
  )
}

/** Every layer on one sheet, for a phone that cannot see the whole rail: tap one to open it. */
const LayersSheet = ({ props }: { props: PhoneProps }) => {
  const { model } = props

  const here =
    getLayerAt(props.state.cursor) ??
    model.groups.find((group) => group.all.includes(props.state.selected))?.index

  return (
    <ul className='m-0 mx-2 mb-10 list-none more-group p-0'>
      {model.groups.map((group) => {
        const size = getLayerSize(group, props.block.layers[group.index], model.marks.isReadIn)
        const isRead = size.isDone
        const threads = props.block.layers[group.index] ?? NO_MARK

        return (
          <li key={group.key}>
            <button
              className='flex min-h-14 w-full items-center gap-2.5 px-3.5 py-1.5 text-start transition-colors duration-150 active:bg-foreground/8'
              onClick={() => {
                props.onPickLayer(group.key)
              }}
              type='button'
            >
              <span
                className={`grid size-6 shrink-0 place-items-center rounded-full font-mono text-sm ${group.index === here ? 'bg-accent text-accent-foreground' : 'text-subtle'}`}
              >
                {isRead && group.index !== here ? (
                  <Check aria-label='read' className='size-3.5 text-success' strokeWidth={3} />
                ) : (
                  String(group.index + 1)
                )}
              </span>
              <span className='grid min-w-0 flex-1 gap-0.5'>
                <span className='text-base/5'>{group.title}</span>
                <SizeSaid size={size} />
              </span>
              {threads.open > 0 ? (
                <StandMark said={getMarkSaid(threads)} stand={threads.stand} />
              ) : null}
              <span className='shrink-0 font-mono text-sm text-subtle tabular-nums'>
                {size.count === 0 ? '—' : `${String(size.read)}/${String(size.count)}`}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export { LayersSheet, MoreActions }
