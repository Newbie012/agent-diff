import { KeyTip } from '@/components/icon-button'
import { useNow } from '@/hooks/use-now'
import { cn } from '@/lib/utils'
import type { SinceReview } from '@/lib/view-types'

import { getMechanicalSaid, getSinceSaid, SinceGlyph } from './since-mark'

type SinceMode = 'since' | 'full'

const MODES: { mode: SinceMode; label: string }[] = [
  { mode: 'since', label: 'Since review' },
  { mode: 'full', label: 'Full diff' },
]

/** Since review or the full diff, as a segmented switch, also on `r`. */
const ModeSwitch = ({ mode, onMode }: { mode: SinceMode; onMode: (mode: SinceMode) => void }) => (
  <KeyTip keys={['r']} label='Since review or full diff'>
    <fieldset className='m-0 inline-flex shrink-0 gap-0.5 rounded-md border-0 bg-secondary p-0.5 max-md:w-full'>
      {MODES.map((one) => (
        <button
          aria-pressed={mode === one.mode}
          className={cn(
            'h-6 press rounded-sm px-2.5 text-xs text-muted-foreground max-md:h-9 max-md:flex-1 max-md:text-sm',
            mode === one.mode && 'bg-background font-medium text-foreground shadow-sm',
          )}
          key={one.mode}
          onClick={() => {
            onMode(one.mode)
          }}
          type='button'
        >
          {one.label}
        </button>
      ))}
    </fieldset>
  </KeyTip>
)

/**
 * Above a file reviewed, then changed: what changed and when, and a switch between the change
 * since review and the full diff. Marking it reviewed again marks the version on screen.
 */
const SinceBar = ({
  since,
  mode,
  onMode,
}: {
  since: SinceReview
  mode: SinceMode | null
  onMode: (mode: SinceMode) => void
}) => {
  const now = useNow()

  return (
    <div className='flex items-center gap-3 border-b border-border px-3 py-1.5 text-xs text-muted-foreground max-md:flex-wrap max-md:px-4 max-md:py-2'>
      {/* On a phone the facts take their own line under the title, whole, rather than a cut half. */}
      <span className='inline-flex min-w-0 flex-1 items-center gap-1.5 max-md:flex-wrap max-md:gap-y-0.5'>
        <SinceGlyph />
        <span className='font-medium whitespace-nowrap text-foreground'>Changed since review</span>
        <span className='truncate max-md:basis-full max-md:ps-4.5 max-md:whitespace-normal'>
          {[getSinceSaid(since, now), getMechanicalSaid(since)].filter(Boolean).join(' · ')}
        </span>
      </span>
      {mode === null ? null : <ModeSwitch mode={mode} onMode={onMode} />}
    </div>
  )
}

export { SinceBar }
