import { Radio as RadioPrimitive } from '@base-ui/react/radio'
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group'
import { cva } from 'class-variance-authority'
import type { VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const radioCardVariants = cva(
  'group/option relative flex touch-none items-start gap-2.5 overflow-hidden rounded-md border p-3 text-start transition-[border-color,background-color] duration-150 ease-out outline-none select-none hover:bg-secondary/50 focus-visible:bg-secondary/50 focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-foreground',
  {
    variants: {
      variant: {
        default: 'border-border hover:border-subtle',
        sent: 'border-muted-foreground hover:border-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive
      className={cn('grid w-full gap-2', className)}
      data-slot='radio-group'
      {...props}
    />
  )
}

function RadioGroupItem({
  className,
  variant,
  children,
  ...props
}: RadioPrimitive.Root.Props & VariantProps<typeof radioCardVariants>) {
  return (
    <RadioPrimitive.Root
      className={cn(radioCardVariants({ variant, className }))}
      data-slot='radio-group-item'
      {...props}
    >
      <span className='mt-1 grid size-3.5 shrink-0 place-items-center rounded-full border border-muted-foreground group-data-checked/option:border-foreground'>
        <RadioPrimitive.Indicator className='size-1.5 rounded-full bg-foreground' />
      </span>
      {children}
    </RadioPrimitive.Root>
  )
}

export { RadioGroup, RadioGroupItem }
