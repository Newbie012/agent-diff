import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useNow } from '@/hooks/use-now'
import { getRelativeTime } from '@/lib/relative-time'
import type { SinceReview } from '@/lib/view-types'

const lines = (count: number) => `${String(count)} ${count === 1 ? 'line' : 'lines'}`
const places = (count: number) => `${String(count)} ${count === 1 ? 'place' : 'places'}`

/** "9 lines in 2 places since you reviewed it, 2h ago", or less when adiff knows less. */
const getSinceSaid = (since: SinceReview, now: number) => {
  const ago = since.at === '' ? '' : `, ${getRelativeTime(since.at, now)} ago`

  if (since.deleted) {
    return `Deleted since you reviewed it${ago}`
  }

  return since.kept
    ? `${lines(since.added + since.removed)} in ${places(since.places)} since you reviewed it${ago}`
    : `Changed since you reviewed it${ago}`
}

/** "Only imports and renames: invite → invitation", when every change since is one of those. */
const getMechanicalSaid = (since: SinceReview) => {
  const { changes } = since

  if (
    changes === undefined ||
    changes.other > 0 ||
    changes.imports + changes.renamed.length === 0
  ) {
    return null
  }

  const renamed = changes.renamed.map((one) => `${one.from} → ${one.to}`).join(', ')
  const kinds = [changes.imports > 0 ? 'imports' : null, renamed === '' ? null : 'renames']

  return `Only ${kinds.filter((kind) => kind !== null).join(' and ')}${renamed === '' ? '' : `: ${renamed}`}`
}

/** A check inside a turning arrow: read before, look again. */
const SinceGlyph = () => (
  <svg aria-hidden className='size-3' fill='none' viewBox='0 0 12 12'>
    <path
      d='M10.4 4.2A4.9 4.9 0 1 0 10.9 7.6'
      stroke='currentColor'
      strokeLinecap='round'
      strokeWidth='1.3'
    />
    <path
      d='M10.9 1.6 10.6 4.5 7.8 4.1'
      stroke='currentColor'
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth='1.3'
    />
    <path
      d='M3.9 6.2 5.4 7.7 8 4.9'
      stroke='currentColor'
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth='1.4'
    />
  </svg>
)

/** A file reviewed, then changed: it reads as unreviewed, with this mark where the check was. */
const SinceMark = ({ since }: { since: SinceReview }) => {
  const now = useNow()

  return (
    <Tooltip>
      <TooltipTrigger render={<span className='inline-flex text-muted-foreground' />}>
        <SinceGlyph />
        <span className='sr-only'>Changed since review</span>
      </TooltipTrigger>
      <TooltipContent>
        <span className='grid gap-0.5'>
          <span className='font-medium'>Changed since review</span>
          <span>{getSinceSaid(since, now)}</span>
          {getMechanicalSaid(since) === null ? null : <span>{getMechanicalSaid(since)}</span>}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}

export { getMechanicalSaid, getSinceSaid, SinceGlyph, SinceMark }
