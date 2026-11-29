import { Check, Eye } from 'lucide-react'
import { useRef, useState } from 'react'

import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useWindowEvent } from '@/hooks/use-window-event'
import type { LiveState } from '@/lib/live-schema'
import { sendAnswer } from '@/lib/live-store'
import { matches, SHORTCUTS } from '@/lib/shortcuts'
import { cn } from '@/lib/utils'
import type { PointView } from '@/lib/view-types'

interface ChoicesProps {
  deck: string
  view: PointView
  live: LiveState
  draft: string | null
  shown: string | null
  onDraft: (value: string | null) => void
}

type Option = PointView['options'][number]

const HOLD_MS = 500
const HOLD_KEYS = new Set([' ', 'Enter'])

interface OptionCardProps {
  option: Option
  isSent: boolean
  isDraft: boolean
  isShown: boolean
  isHolding: boolean
  hasJustSent: boolean
  onHoldStart: (value: string) => void
  onHoldEnd: () => void
}

const SentBadge = ({ hasJustSent }: { hasJustSent: boolean }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 rounded-sm border border-border px-1.5 text-xs font-normal text-muted-foreground',
      hasJustSent && 'animate-settle border-success text-success',
    )}
  >
    {hasJustSent ? <Check className='size-3' /> : null}
    Sent
  </span>
)

const PreviewMark = ({ isShown }: { isShown: boolean }) => (
  <span
    className={cn(
      'ms-auto inline-flex text-subtle transition-colors duration-150 ease-out',
      isShown && 'text-foreground',
    )}
  >
    <Eye aria-hidden className='size-3.5' />
    <span className='sr-only'>{isShown ? 'On the slide' : 'Click to preview on the slide'}</span>
  </span>
)

const OptionCard = ({
  option,
  isSent,
  isDraft,
  isShown,
  isHolding,
  hasJustSent,
  onHoldStart: handleHoldStart,
  onHoldEnd: handleHoldEnd,
}: OptionCardProps) => (
  <RadioGroupItem
    onKeyDown={(event) => {
      if (HOLD_KEYS.has(event.key) && !event.repeat) {
        handleHoldStart(option.value)
      }
    }}
    onKeyUp={(event) => {
      if (HOLD_KEYS.has(event.key)) {
        handleHoldEnd()
      }
    }}
    onPointerCancel={handleHoldEnd}
    onPointerDown={() => {
      handleHoldStart(option.value)
    }}
    onPointerLeave={handleHoldEnd}
    onPointerUp={handleHoldEnd}
    value={option.value}
    variant={isSent ? 'sent' : 'default'}
  >
    <span
      aria-hidden
      className='pointer-events-none absolute inset-0 hold-fill bg-foreground/10'
      data-holding={isHolding}
    />
    <span className='relative grid min-w-0 flex-1 gap-0.5'>
      <span className='flex items-center gap-2 font-medium'>
        {option.label}
        {isSent ? <SentBadge hasJustSent={hasJustSent} /> : null}
        {option.blocks === undefined ? null : <PreviewMark isShown={isShown} />}
      </span>
      {option.recommended === true ? (
        <span className='text-xs text-success'>Recommended</span>
      ) : null}
      {option.hint === undefined ? null : (
        <span className='text-sm text-muted-foreground'>{option.hint}</span>
      )}
      {isDraft ? (
        <span className='animate-enter text-xs text-subtle'>Hold to send · ⌘↵</span>
      ) : null}
    </span>
  </RadioGroupItem>
)

const useHold = (send: (value: string) => Promise<void>) => {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [holding, setHolding] = useState<string | null>(null)

  const handleEnd = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current)
      timer.current = null
    }

    setHolding(null)
  }

  const handleStart = (value: string) => {
    handleEnd()
    setHolding(value)

    timer.current = setTimeout(() => {
      timer.current = null
      setHolding(null)
      void send(value)
    }, HOLD_MS)
  }

  return { holding, handleStart, handleEnd }
}

const Choices = ({ deck, view, live, draft, shown, onDraft }: ChoicesProps) => {
  const sent = live.answers[view.id]?.choice ?? null
  const [justSent, setJustSent] = useState<string | null>(null)

  const send = async (value: string) => {
    await sendAnswer(deck, view.id, { choice: value, note: live.answers[view.id]?.note ?? '' })
    onDraft(null)
    setJustSent(value)
  }

  const hold = useHold(send)

  useWindowEvent('keydown', (event) => {
    if (matches(event, SHORTCUTS.submit) && draft !== null) {
      event.preventDefault()
      void send(draft)
    }
  })

  return (
    <RadioGroup
      aria-label='Your call'
      onValueChange={(value) => {
        const picked = typeof value === 'string' ? value : null

        onDraft(picked === sent ? null : picked)
      }}
      value={draft ?? sent ?? ''}
    >
      {view.options.map((option) => (
        <OptionCard
          hasJustSent={justSent === option.value}
          isDraft={draft === option.value}
          isHolding={hold.holding === option.value && sent !== option.value}
          isSent={sent === option.value}
          isShown={shown === option.value}
          key={option.value}
          onHoldEnd={hold.handleEnd}
          onHoldStart={(value) => {
            if (value !== sent) {
              hold.handleStart(value)
            }
          }}
          option={option}
        />
      ))}
    </RadioGroup>
  )
}

export { Choices }
