import { cn } from '@/lib/utils'

const THOUSAND = 1000

/** 4237 reads as 4.2k; a size is a glance, not a count. */
const shortCount = (count: number) =>
  count >= THOUSAND ? `${(count / THOUSAND).toFixed(1).replace(/\.0$/u, '')}k` : String(count)

/**
 * The lines a diff adds and removes, `+12 −3`. A side with no lines is left out; a file with none
 * (binary, a mode change) shows nothing.
 */
const LineCounts = ({
  added,
  removed,
  className,
}: {
  added: number
  removed: number
  className?: string
}) =>
  added === 0 && removed === 0 ? null : (
    <span className={cn('shrink-0 tabular-nums', className)}>
      {added === 0 ? null : <span className='text-sign-add'>{`+${shortCount(added)}`}</span>}
      {added === 0 || removed === 0 ? null : ' '}
      {removed === 0 ? null : <span className='text-sign-del'>{`−${shortCount(removed)}`}</span>}
    </span>
  )

export { LineCounts, shortCount }
