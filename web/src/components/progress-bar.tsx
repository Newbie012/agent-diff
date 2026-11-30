import { cn } from '@/lib/utils'

const PERCENT = 100

/** A thin bar for how much of something is done; it grows when the count does. */
const ProgressBar = ({
  done,
  total,
  className,
}: {
  done: number
  total: number
  className?: string
}) => (
  <span aria-hidden className={cn('h-0.75 overflow-hidden rounded-full bg-secondary', className)}>
    <span
      className='progress-fill'
      ref={(node) => {
        node?.style.setProperty('--fill', `${String(total === 0 ? 0 : (done * PERCENT) / total)}%`)
      }}
    />
  </span>
)

export { ProgressBar }
