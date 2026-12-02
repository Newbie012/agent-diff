import { Check, SquareArrowOutUpRight } from 'lucide-react'

import { IconButton, KeyTip } from '@/components/icon-button'
import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { toggleNoted, toggleOthersShown, toggleReadDimmed } from '@/lib/review-prefs-store'
import { cn } from '@/lib/utils'

const EDITOR_KEY = { key: 'e', keys: ['e'] }

/** A switch in the file header, shown only while the rail reads by layers. */
const PrefSwitch = ({
  isOn,
  label,
  said,
  shortcutKey,
  onToggle,
}: {
  isOn: boolean
  label: string
  said: string
  shortcutKey: string
  onToggle: () => void
}) => (
  <KeyTip keys={[shortcutKey]} label={said} side='bottom'>
    <button
      aria-pressed={isOn}
      className='group inline-flex h-6 items-center gap-1.75 rounded-md px-2 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground'
      data-on={isOn ? '' : undefined}
      onClick={onToggle}
      type='button'
    >
      <span
        aria-hidden
        className='relative h-4 w-6.5 rounded-full bg-secondary transition-colors duration-200 group-data-on:bg-sign-add'
      >
        <span className='absolute inset-s-0.5 top-0.5 size-3 rounded-full bg-muted-foreground transition-transform duration-200 ease-out group-data-on:translate-x-2.5 group-data-on:bg-white' />
      </span>
      {label}
    </button>
  </KeyTip>
)

/**
 * Layer notes over the code, and every other layer's lines in place rather than folded. A stacked
 * layer reads its own diff, which holds no other layer's lines, so it has only the notes.
 */
const LayerSwitches = ({ hasOthers }: { hasOthers: boolean }) => {
  const { isNoted, isOthersShown, isReadDimmed } = useReviewPrefs()

  return (
    <>
      <PrefSwitch
        isOn={isNoted}
        label='Notes'
        onToggle={toggleNoted}
        said='Layer notes over the code'
        shortcutKey='I'
      />
      {hasOthers ? (
        <PrefSwitch
          isOn={isOthersShown}
          label='Other layers'
          onToggle={toggleOthersShown}
          said="Other layers' lines in place, quiet, rather than folded"
          shortcutKey='O'
        />
      ) : (
        <PrefSwitch
          isOn={isReadDimmed}
          label='Read blocks'
          onToggle={toggleReadDimmed}
          said='Blocks already read drawn quieter, in their colours'
          shortcutKey='Q'
        />
      )}
    </>
  )
}

/** The shown file's own actions, in its header: mark it reviewed, open it in the editor. */
const FileActions = ({
  isReviewed,
  isLayered,
  isStacked,
  canOpen,
  onPress,
}: {
  isReviewed: boolean
  /** The rail reads by layers, so the layer's notes can show over the code. */
  isLayered: boolean
  /** The open layer is stacked: its own diff, with no other layer's lines to show. */
  isStacked: boolean
  canOpen: boolean
  onPress: (key: string) => void
}) => (
  <span className='inline-flex shrink-0 items-center gap-1 font-sans'>
    {isLayered ? <LayerSwitches hasOthers={!isStacked} /> : null}
    <KeyTip keys={['m']} side='bottom'>
      <button
        aria-pressed={isReviewed}
        className='inline-flex h-6 press items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground aria-pressed:text-success'
        onClick={() => {
          onPress('m')
        }}
        type='button'
      >
        <span
          aria-hidden
          className={cn(
            'grid size-3.25 place-items-center rounded-sm border transition-colors duration-150',
            isReviewed ? 'border-success bg-success text-background' : 'border-input',
          )}
        >
          <Check
            className='size-2.5 icon-swap'
            data-off={isReviewed ? undefined : ''}
            strokeWidth={3}
          />
        </span>
        {isReviewed ? 'Reviewed' : 'Mark reviewed'}
      </button>
    </KeyTip>
    {canOpen ? (
      <IconButton
        label='Open in editor'
        onClick={() => {
          onPress('e')
        }}
        shortcut={EDITOR_KEY}
        size='icon-xs'
      >
        <SquareArrowOutUpRight />
      </IconButton>
    ) : null}
  </span>
)

export { FileActions }
