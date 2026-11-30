import { ArrowRight, Copy, Minus, Plus } from 'lucide-react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { RenderedReviewFile } from '@/lib/view-types'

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

export { SinceMark } from './since-mark'
export { KindMarks, StatusMark }
