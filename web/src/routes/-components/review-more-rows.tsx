import { ChevronRight } from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'

interface MoreAction {
  id: string
  icon: ComponentType<{ className?: string }>
  label: string
  /** A line under the label, for an action whose name alone says too little. */
  note?: string
  /** A toggle shows a switch, on or off. */
  isOn?: boolean
  /** What the action is set to now, before its chevron. */
  value?: string
  isShown?: boolean
  onPress: () => void
}

/** An iOS switch: a wide track and a pill thumb that slides across. */
const Switch = ({ isOn }: { isOn: boolean }) => (
  <span
    aria-hidden
    className='relative h-7 w-16 shrink-0 rounded-full bg-foreground/16 transition-colors duration-200 data-on:bg-sign-add'
    data-on={isOn ? '' : undefined}
  >
    <span className='absolute inset-s-0.5 top-0.5 h-6 w-9.5 switch-thumb rounded-full bg-white shadow-sm' />
  </span>
)

const MoreRow = ({ action }: { action: MoreAction }) => {
  const Icon = action.icon
  const isToggle = action.isOn !== undefined

  return (
    <li>
      <button
        aria-checked={isToggle ? action.isOn : undefined}
        className='flex min-h-13 w-full items-center gap-3 px-3.5 py-1.5 text-start text-base/5 text-foreground transition-colors duration-150 active:bg-foreground/8'
        onClick={() => {
          action.onPress()
        }}
        role={isToggle ? 'switch' : undefined}
        type='button'
      >
        <span className='grid size-7.5 shrink-0 place-items-center rounded-lg bg-foreground/9'>
          <Icon className='size-4.5' />
        </span>
        <span className='grid min-w-0 flex-1 gap-0.5'>
          <span>{action.label}</span>
          {action.note === undefined ? null : (
            <span className='text-ui text-muted-foreground'>{action.note}</span>
          )}
        </span>
        {action.value === undefined ? null : (
          <span className='max-w-32 truncate font-mono text-ui text-muted-foreground'>
            {action.value}
          </span>
        )}
        {isToggle ? (
          <Switch isOn={action.isOn === true} />
        ) : (
          <ChevronRight aria-hidden className='size-4 shrink-0 text-subtle' />
        )}
      </button>
    </li>
  )
}

const MoreGroup = ({
  title,
  actions,
  extra = null,
}: {
  title: string
  actions: MoreAction[]
  /** A row of its own after the actions, such as a slider. */
  extra?: ReactNode
}) => {
  const shown = actions.filter((action) => action.isShown !== false)

  return shown.length === 0 ? null : (
    <section>
      <h3 className='m-0 px-4 pt-3.5 pb-1.5 text-ui font-normal text-muted-foreground'>{title}</h3>
      <ul className='m-0 list-none more-group p-0'>
        {shown.map((action) => (
          <MoreRow action={action} key={action.id} />
        ))}
        {extra}
      </ul>
    </section>
  )
}

export { CodeSizeRow } from './code-size'
export { MoreGroup }
export type { MoreAction }
