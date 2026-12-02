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

const filesSaid = (count: number) => `${String(count)} ${count === 1 ? 'file' : 'files'}`

/** A size at a glance: how many files, then the lines they add and remove, `3 files · +12 −3`. */
const FilesSize = ({
  count,
  added,
  removed,
}: {
  count: number
  added: number
  removed: number
}) => (
  <>
    {filesSaid(count)}
    {added === 0 && removed === 0 ? null : (
      <>
        {' · '}
        <LineCounts added={added} removed={removed} />
      </>
    )}
  </>
)

export { FilesSize, filesSaid, LineCounts, shortCount }
