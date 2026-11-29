import { Popover as PopoverPrimitive } from '@base-ui/react/popover'

import { cn } from '@/lib/utils'

function Popover({ ...props }: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot='popover' {...props} />
}

function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props) {
  return (
    <PopoverPrimitive.Title
      className={cn('m-0 truncate text-sm font-medium', className)}
      data-slot='popover-title'
      {...props}
    />
  )
}

function PopoverContent({
  className,
  side = 'bottom',
  sideOffset = 4,
  align = 'start',
  anchor,
  children,
  ...props
}: PopoverPrimitive.Popup.Props & {
  side?: PopoverPrimitive.Positioner.Props['side']
  sideOffset?: number
  align?: PopoverPrimitive.Positioner.Props['align']
  anchor?: PopoverPrimitive.Positioner.Props['anchor']
}) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        anchor={anchor}
        className='isolate z-50 data-anchor-hidden:invisible'
        side={side}
        sideOffset={sideOffset}
      >
        <PopoverPrimitive.Popup
          className={cn(
            'pop-menu rounded-lg border border-border bg-popover text-sm text-popover-foreground shadow-md outline-none',
            className,
          )}
          data-slot='popover-content'
          {...props}
        >
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

export { Popover, PopoverContent, PopoverTitle }
