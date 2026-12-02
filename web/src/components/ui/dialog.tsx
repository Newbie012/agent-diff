import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { useCallback } from 'react'

import { Kbd } from '@/components/ui/kbd'
import { attachKeyboardInset } from '@/hooks/use-keyboard-inset'
import { useLatest } from '@/hooks/use-latest'
import { attachSheetDrag } from '@/hooks/use-sheet-drag'
import { attachTabWrap } from '@/lib/tab-wrap'
import { cn } from '@/lib/utils'

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot='dialog' {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot='dialog-close' {...props} />
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      className={cn('sr-only', className)}
      data-slot='dialog-title'
      {...props}
    />
  )
}

const POPUPS = {
  fill: 'fixed inset-0 transition-[opacity,scale] duration-200 ease-out data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
  sheet:
    'dialog-sheet flex flex-col overflow-hidden text-sm text-popover-foreground md:rounded-xl md:border md:border-border md:bg-popover md:shadow-sheet',
  /** A sheet wider and of a fixed height, so moving between its sections never resizes it. */
  wide: 'dialog-sheet settings-sheet flex flex-col overflow-hidden text-sm text-popover-foreground md:rounded-xl md:border md:border-border md:bg-popover md:shadow-sheet',
} as const

type PopupRef = DialogPrimitive.Popup.Props['ref']

const giveNode = (ref: PopupRef, node: HTMLDivElement | null) => {
  if (typeof ref === 'function') {
    ref(node)
  } else if (ref !== null && ref !== undefined) {
    ref.current = node
  }
}

/**
 * Gives the popup to the caller's ref too and keeps Tab inside it. A sheet also follows a swipe down
 * to close it, and sits above a phone's keyboard, keeping the box typed in it in view. The callback
 * stays the same across renders: a new one would detach the swipe's listeners, and a page that
 * redraws mid-drag would leave the sheet where the finger let go.
 */
const usePopupRef = (ref: PopupRef, isSheet: boolean) => {
  const latest = useLatest(ref)

  return useCallback(
    (node: HTMLDivElement | null) => {
      if (node === null) {
        return undefined
      }

      const given = latest.current

      const stops = isSheet
        ? [attachTabWrap(node), attachSheetDrag(node), attachKeyboardInset(node)]
        : [attachTabWrap(node)]

      giveNode(given, node)

      return () => {
        for (const stop of stops) {
          stop()
        }

        giveNode(given, null)
      }
    },
    [latest, isSheet],
  )
}

function DialogContent({
  className,
  variant = 'fill',
  ref,
  ...props
}: DialogPrimitive.Popup.Props & { variant?: keyof typeof POPUPS }) {
  const popupRef = usePopupRef(ref, variant !== 'fill')

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop
        className='fixed inset-0 z-30 bg-overlay transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0'
        data-slot='dialog-overlay'
        forceRender={variant !== 'fill'}
      />
      <DialogPrimitive.Popup
        className={cn('z-30 outline-none', POPUPS[variant], className)}
        data-slot='dialog-content'
        data-variant={variant === 'fill' ? 'fill' : 'sheet'}
        ref={popupRef}
        {...props}
      />
    </DialogPrimitive.Portal>
  )
}

/** The grabber iOS draws on a sheet, shown on a phone only. */
function DialogGrabber() {
  return (
    <span
      aria-hidden
      className='absolute inset-s-1/2 top-2 h-1.25 w-9 -translate-x-1/2 rounded-full bg-foreground/28 md:hidden'
    />
  )
}

/** A phone sheet's round close, a 44px target around a 32px circle. */
function DialogRoundClose() {
  return (
    <DialogPrimitive.Close
      aria-label='Close'
      className='grid size-11 shrink-0 press place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring'
    >
      <span className='grid size-8 place-items-center rounded-full bg-foreground/10 text-foreground'>
        <X aria-hidden className='size-4' strokeWidth={2.25} />
      </span>
    </DialogPrimitive.Close>
  )
}

function DialogHeader({ title }: { title: string }) {
  return (
    <div
      className='flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border ps-4 pe-3 max-md:relative max-md:h-14 max-md:border-0 max-md:ps-6 max-md:pt-2'
      data-slot='dialog-header'
    >
      <DialogGrabber />
      <DialogPrimitive.Title className='m-0 text-sm font-medium text-foreground max-md:text-lg max-md:font-semibold'>
        {title}
      </DialogPrimitive.Title>
      <DialogPrimitive.Close
        aria-label='Close'
        className='flex press items-center gap-1.5 rounded-md px-1.5 py-1 text-xs text-subtle outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-11 max-md:justify-center max-md:p-0'
      >
        <span className='max-md:hidden'>
          <Kbd>Esc</Kbd>
        </span>
        <span className='hidden size-8 place-items-center rounded-full bg-foreground/10 text-foreground max-md:grid'>
          <X aria-hidden className='size-4' strokeWidth={2.25} />
        </span>
      </DialogPrimitive.Close>
    </div>
  )
}

function DialogBody({ children }: { children: React.ReactNode }) {
  return (
    <div className='min-h-0 flex-1 overflow-auto overscroll-contain' data-slot='dialog-body'>
      {children}
    </div>
  )
}

function DialogFooter({ children }: { children: React.ReactNode }) {
  return (
    <div
      className='flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-wash px-4 py-2.5 text-xs text-muted-foreground'
      data-slot='dialog-footer'
    >
      {children}
    </div>
  )
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogGrabber,
  DialogHeader,
  DialogRoundClose,
  DialogTitle,
}
