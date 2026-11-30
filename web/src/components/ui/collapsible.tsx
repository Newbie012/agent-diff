'use client'

import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'
import { cva } from 'class-variance-authority'
import type { VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const collapsibleTriggerVariants = cva(
  'group/trigger flex w-full items-center gap-1.5 text-start transition-colors duration-150 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
  {
    variants: {
      size: {
        default: 'h-11 rounded-md px-1 text-sm font-medium text-foreground hover:bg-secondary',
        sm: 'gap-1 text-xs hover-text',
        row: 'h-9 border-t border-border px-3 text-xs text-muted-foreground hover:bg-row-hover hover:text-foreground focus-visible:text-foreground',
      },
    },
    defaultVariants: {
      size: 'default',
    },
  },
)

function Collapsible({ ...props }: CollapsiblePrimitive.Root.Props) {
  return <CollapsiblePrimitive.Root data-slot='collapsible' {...props} />
}

function CollapsibleTrigger({
  className,
  size,
  ...props
}: CollapsiblePrimitive.Trigger.Props & VariantProps<typeof collapsibleTriggerVariants>) {
  return (
    <CollapsiblePrimitive.Trigger
      className={cn(collapsibleTriggerVariants({ size, className }))}
      data-slot='collapsible-trigger'
      {...props}
    />
  )
}

const collapsibleContentVariants = cva('', {
  variants: {
    variant: {
      default:
        'h-(--collapsible-panel-height) overflow-clip transition-[height,opacity] duration-200 ease-out data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-opacity',
      room: 'room-panel',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
})

function CollapsibleContent({
  className,
  variant,
  ...props
}: CollapsiblePrimitive.Panel.Props & VariantProps<typeof collapsibleContentVariants>) {
  return (
    <CollapsiblePrimitive.Panel
      className={cn(collapsibleContentVariants({ variant, className }))}
      data-slot='collapsible-content'
      {...props}
    />
  )
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
