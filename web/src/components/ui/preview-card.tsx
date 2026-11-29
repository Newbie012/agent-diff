import { PreviewCard as PreviewCardPrimitive } from '@base-ui/react/preview-card'

import { cn } from '@/lib/utils'

const createPreviewCardHandle = PreviewCardPrimitive.createHandle

function PreviewCard<Payload>({ ...props }: PreviewCardPrimitive.Root.Props<Payload>) {
  return <PreviewCardPrimitive.Root data-slot='preview-card' {...props} />
}

function PreviewCardTrigger<Payload>({ ...props }: PreviewCardPrimitive.Trigger.Props<Payload>) {
  return <PreviewCardPrimitive.Trigger data-slot='preview-card-trigger' {...props} />
}

function PreviewCardContent({
  className,
  side = 'right',
  sideOffset = 12,
  align = 'start',
  anchor,
  size = 'default',
  children,
  ...props
}: PreviewCardPrimitive.Popup.Props & {
  side?: PreviewCardPrimitive.Positioner.Props['side']
  sideOffset?: number
  align?: PreviewCardPrimitive.Positioner.Props['align']
  anchor?: PreviewCardPrimitive.Positioner.Props['anchor']
  size?: 'default' | 'code'
}) {
  return (
    <PreviewCardPrimitive.Portal>
      <PreviewCardPrimitive.Positioner
        align={align}
        anchor={anchor}
        className='isolate z-50 data-anchor-hidden:invisible'
        side={side}
        sideOffset={sideOffset}
      >
        <PreviewCardPrimitive.Popup
          className={cn(
            'origin-(--transform-origin) rounded-lg border border-border bg-popover text-popover-foreground shadow-md transition-[opacity,scale,translate] ease-out data-ending-style:scale-97 data-ending-style:opacity-0 data-starting-style:scale-97 data-starting-style:opacity-0 motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
            size === 'code'
              ? 'type-hover duration-150'
              : 'w-80 p-3 duration-200 data-ending-style:-translate-x-2 data-starting-style:-translate-x-2 motion-reduce:data-ending-style:translate-x-0 motion-reduce:data-starting-style:translate-x-0',
            className,
          )}
          data-slot='preview-card-content'
          {...props}
        >
          {children}
        </PreviewCardPrimitive.Popup>
      </PreviewCardPrimitive.Positioner>
    </PreviewCardPrimitive.Portal>
  )
}

export { createPreviewCardHandle, PreviewCard, PreviewCardContent, PreviewCardTrigger }
