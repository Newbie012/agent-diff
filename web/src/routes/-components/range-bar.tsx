import { GitCommitHorizontal } from 'lucide-react'

import { Hint } from '@/components/icon-button'
import type { LayerRange, MovedLayer } from '@/lib/stack-types'
import type { ReviewLayer } from '@/lib/view-types'

const SHORT = 7

const short = (sha: string) => sha.slice(0, SHORT)

/** A ref the agent gave as a name, not as the commit itself, is worth naming beside the commit. */
const isNamed = (name: string, sha: string) => name !== '' && !sha.startsWith(name)

const getRangeSaid = (range: LayerRange) => {
  const from = isNamed(range.parent, range.from)
    ? `${range.parent} (${short(range.from)})`
    : short(range.from)

  const to = isNamed(range.ref, range.at) ? `${range.ref} (${short(range.at)})` : short(range.at)

  return `This layer's own diff, from ${from} to ${to}, not the branch's`
}

/**
 * Over a file in a stacked layer: the layer it is read in and the commits its diff runs between,
 * since the same file reads differently in each layer of the stack.
 */
const RangeBar = ({ layer, moved }: { layer: ReviewLayer; moved: MovedLayer | undefined }) => {
  const { range } = layer

  if (range === null) {
    return null
  }

  return (
    <div className='flex items-center gap-1.5 border-b border-border px-3 py-1.5 text-xs text-muted-foreground max-md:px-4 max-md:py-2'>
      <GitCommitHorizontal aria-hidden className='size-3.5 shrink-0' />
      <span className='font-medium whitespace-nowrap text-foreground'>{`Layer ${layer.address}`}</span>
      <span className='min-w-0 truncate wrap-anywhere'>{layer.title}</span>
      <Hint label={getRangeSaid(range)}>
        <span className='ms-auto shrink-0 font-mono whitespace-nowrap text-subtle tabular-nums'>
          {`${short(range.from)}..${short(range.at)}`}
        </span>
      </Hint>
      {moved === undefined ? null : (
        <span className='shrink-0 whitespace-nowrap text-stand-asked'>
          {`${moved.ref} moved to ${short(moved.now)}`}
        </span>
      )}
    </div>
  )
}

export { RangeBar }
