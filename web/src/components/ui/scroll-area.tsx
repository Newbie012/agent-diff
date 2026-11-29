import { ScrollArea as ScrollAreaPrimitive } from '@base-ui/react/scroll-area'
import { cva } from 'class-variance-authority'
import type { VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const viewportVariants = cva('size-full outline-none', {
  variants: {
    variant: {
      default: '',
      fade: 'chat-scroll',
      queue: 'queue-scroll',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
})

function ScrollArea({
  className,
  variant,
  viewportRef,
  onScroll: handleScroll,
  children,
  ...props
}: ScrollAreaPrimitive.Root.Props &
  VariantProps<typeof viewportVariants> & {
    viewportRef?: React.Ref<HTMLDivElement>
    onScroll?: React.UIEventHandler<HTMLDivElement>
  }) {
  return (
    <ScrollAreaPrimitive.Root
      className={cn('relative size-full min-h-0', className)}
      data-slot='scroll-area'
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        className={viewportVariants({ variant })}
        data-slot='scroll-area-viewport'
        onScroll={handleScroll}
        ref={viewportRef}
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollAreaPrimitive.Scrollbar
        className='flex w-2 touch-none p-px opacity-0 transition-opacity select-none data-hovering:opacity-100 data-scrolling:opacity-100'
        data-slot='scroll-area-scrollbar'
        orientation='vertical'
      >
        <ScrollAreaPrimitive.Thumb className='relative flex-1 rounded-full bg-border' />
      </ScrollAreaPrimitive.Scrollbar>
    </ScrollAreaPrimitive.Root>
  )
}

export { ScrollArea }
