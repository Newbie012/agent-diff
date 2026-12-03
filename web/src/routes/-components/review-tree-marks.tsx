import { ArrowRight, Copy, Minus, Plus } from 'lucide-react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getMechanicalKinds } from '@/lib/since-review'
import { cn } from '@/lib/utils'
import type {
  LayerPartly,
  RenderedReview,
  RenderedReviewFile,
  ReviewLayer,
  SinceReview,
} from '@/lib/view-types'

const STATUS_MARKS = {
  added: { Icon: Plus, label: () => 'New file', tone: 'text-sign-add' },
  deleted: { Icon: Minus, label: () => 'Deleted file', tone: 'text-sign-del' },
  renamed: {
    Icon: ArrowRight,
    label: (from: string) => `Renamed from ${from}`,
    tone: 'text-subtle',
  },
  copied: { Icon: Copy, label: (from: string) => `Copied from ${from}`, tone: 'text-subtle' },
} as const

const StatusMark = ({ file }: { file: RenderedReviewFile }) => {
  if (file.status === 'modified') {
    return null
  }

  const { Icon, label, tone } = STATUS_MARKS[file.status]
  const said = label(file.previousPath)

  return (
    <Tooltip>
      <TooltipTrigger render={<span className={cn('inline-flex shrink-0', tone)} />}>
        <Icon aria-hidden className='size-3' />
        <span className='sr-only'>{said}</span>
      </TooltipTrigger>
      <TooltipContent>{said}</TooltipContent>
    </Tooltip>
  )
}

const KIND_MARKS = [
  { short: 'bin', label: 'Binary file', isOn: (file: RenderedReviewFile) => file.isBinary },
  { short: 'gen', label: 'Generated file', isOn: (file: RenderedReviewFile) => file.isGenerated },
] as const

const KindMarks = ({ file }: { file: RenderedReviewFile }) =>
  KIND_MARKS.filter((mark) => mark.isOn(file)).map((mark) => (
    <Tooltip key={mark.short}>
      <TooltipTrigger render={<span className='shrink-0 text-subtle' />}>
        {mark.short}
      </TooltipTrigger>
      <TooltipContent>{mark.label}</TooltipContent>
    </Tooltip>
  ))

/** What a file not read yet in this layer has to say: changed since review, or partly read. */
const getFileNews = ({
  block,
  layer,
  path,
  isRead,
}: {
  block: RenderedReview
  layer: ReviewLayer | undefined
  path: string
  isRead: boolean
}) => {
  const sinces = layer?.range ? layer.since : block.since

  return {
    since: isRead ? undefined : sinces.find((one) => one.path === path),
    partly: isRead ? undefined : layer?.partly.find((one) => one.path === path),
  }
}

/**
 * A partly read file's new blocks, "3 new", with how many of them are read in its tooltip; "renamed"
 * in their place when every change since the version read is a rename or an import.
 */
const NewBlocks = ({
  partly,
  since,
}: {
  partly: LayerPartly | undefined
  since: SinceReview | undefined
}) => {
  const kinds = getMechanicalKinds(since)

  if (partly === undefined) {
    return null
  }

  return kinds === null ? (
    <span
      className='shrink-0 text-subtle tabular-nums'
      title={`${String(partly.read)} of ${String(partly.total)} blocks already read`}
    >
      {`${String(partly.total - partly.read)} new`}
    </span>
  ) : (
    <span className='shrink-0 text-subtle'>{kinds}</span>
  )
}

export { CutName } from './cut-name'
export { SinceMark } from './since-mark'
export { getFileNews, KindMarks, NewBlocks, StatusMark }
