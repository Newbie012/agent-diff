import type { ReactNode } from 'react'

import { Kbd } from '@/components/ui/kbd'
import { cn } from '@/lib/utils'

/** An on and off switch, as a real `role="switch"` button. */
const SettingSwitch = ({
  isOn,
  label,
  onToggle,
}: {
  isOn: boolean
  label: string
  onToggle: () => void
}) => (
  <button
    aria-checked={isOn}
    aria-label={label}
    className='group relative h-4.5 w-7.5 shrink-0 press rounded-full bg-secondary transition-colors duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring aria-checked:bg-sign-add'
    onClick={onToggle}
    role='switch'
    type='button'
  >
    <span
      aria-hidden
      className='absolute inset-s-0.5 top-0.5 size-3.5 rounded-full bg-muted-foreground transition-transform duration-150 ease-out group-aria-checked:translate-x-3 group-aria-checked:bg-white'
    />
  </button>
)

/** One setting: its title, its key as a faint chip, one line saying what it does, its control. */
const SettingRow = ({
  title,
  note,
  shortcut,
  children,
}: {
  title: ReactNode
  note: ReactNode
  shortcut: string | null
  children: ReactNode
}) => (
  <div className='flex min-h-15 items-center gap-6 border-b border-border px-4 py-2.5 last:border-b-0'>
    <div className='min-w-0 flex-1'>
      <div className='text-ui font-medium text-foreground'>
        {title}
        {shortcut === null ? null : (
          <span className='ms-2 inline-flex align-middle opacity-75'>
            <Kbd>{shortcut}</Kbd>
          </span>
        )}
      </div>
      <div className='mt-0.5 text-xs text-muted-foreground'>{note}</div>
    </div>
    {children}
  </div>
)

/** A titled card of rows, as the settings sheet groups them. */
const SettingCard = ({
  title,
  aside = '',
  className,
  children,
}: {
  title: string
  aside?: string
  className?: string
  children: ReactNode
}) => (
  <section className={cn('flex flex-col gap-2', className)}>
    <h3 className='m-0 ms-0.5 text-sm font-semibold text-foreground'>
      {title}
      {aside === '' ? null : <span className='ms-2 text-xs font-normal text-subtle'>{aside}</span>}
    </h3>
    <div className='overflow-hidden rounded-lg border border-border bg-background'>{children}</div>
  </section>
)

export { SettingCard, SettingRow, SettingSwitch }
