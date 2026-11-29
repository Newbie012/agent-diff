import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { createContext, use, useCallback, useState } from 'react'
import type { ReactNode } from 'react'

import { IconButton } from '@/components/icon-button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { isTyping, SHORTCUTS } from '@/lib/shortcuts'
import { cn } from '@/lib/utils'

interface GalleryImage {
  src: string
  label: string
}

interface GalleryState {
  pages: GalleryImage[][]
  index: number
}

type OpenGallery = (pages: GalleryImage[][], index: number) => void

const GalleryContext = createContext<OpenGallery>(() => undefined)

const GalleryNav = ({
  index,
  count,
  noun,
  go,
}: {
  index: number
  count: number
  noun: string
  go: (step: number) => void
}) => (
  <div className='sticky top-0 z-1 flex items-center gap-3 text-sm text-muted-foreground'>
    <IconButton
      label={`Previous ${noun}`}
      onClick={() => {
        go(-1)
      }}
      shortcut={SHORTCUTS.previous}
      variant='outline'
    >
      <ChevronLeft />
    </IconButton>
    <span className='tabular-nums'>
      {index + 1} / {count}
    </span>
    <IconButton
      label={`Next ${noun}`}
      onClick={() => {
        go(1)
      }}
      shortcut={SHORTCUTS.next}
      variant='outline'
    >
      <ChevronRight />
    </IconButton>
  </div>
)

interface GalleryFrameProps {
  title: string
  noun: string
  index: number
  count: number
  onIndex: (index: number) => void
  onClose: () => void
  children: ReactNode
}

const GalleryFrame = ({
  title,
  noun,
  index,
  count,
  onIndex: handleIndex,
  onClose: handleClose,
  children,
}: GalleryFrameProps) => {
  const go = (step: number) => {
    handleIndex((index + step + count) % count)
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (
      count > 1 &&
      !isTyping(event.target) &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      event.preventDefault()
      go(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }

  return (
    <Dialog
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          handleClose()
        }
      }}
      open
    >
      <DialogContent data-gallery onKeyDown={handleKeyDown}>
        <DialogTitle>{title}</DialogTitle>
        <div className='flex size-full flex-col items-center gap-4 overflow-auto p-8'>
          <button
            aria-label='Close'
            className='fixed inset-0 cursor-zoom-out'
            onClick={handleClose}
            tabIndex={-1}
            type='button'
          />
          <div className='fixed inset-e-4 top-4 z-1'>
            <IconButton
              label='Close'
              onClick={handleClose}
              shortcut={SHORTCUTS.close}
              variant='outline'
            >
              <X />
            </IconButton>
          </div>
          {count > 1 ? <GalleryNav count={count} go={go} index={index} noun={noun} /> : null}
          {children}
        </div>
      </DialogContent>
    </Dialog>
  )
}

const GalleryView = ({
  state,
  onIndex: handleIndex,
  onClose: handleClose,
}: {
  state: GalleryState
  onIndex: (index: number) => void
  onClose: () => void
}) => {
  const { pages, index } = state
  const page = pages[index] ?? []

  return (
    <GalleryFrame
      count={pages.length}
      index={index}
      noun='image'
      onClose={handleClose}
      onIndex={handleIndex}
      title='Full-size image'
    >
      <div className='pointer-events-none relative flex flex-wrap items-start justify-center gap-6'>
        {page.map((image) => (
          <figure className='m-0 grid gap-2' key={image.src}>
            {image.label === '' ? null : (
              <figcaption className='text-sm text-muted-foreground'>{image.label}</figcaption>
            )}
            <img
              alt={image.label}
              className={cn('block fit-viewport bg-shot', page.length > 1 && 'fit-half-viewport')}
              src={image.src}
            />
          </figure>
        ))}
      </div>
    </GalleryFrame>
  )
}

const GalleryProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<GalleryState | null>(null)

  const openGallery = useCallback<OpenGallery>((pages, index) => {
    setState({ pages, index })
  }, [])

  return (
    <GalleryContext value={openGallery}>
      {children}
      {state ? (
        <GalleryView
          onClose={() => {
            setState(null)
          }}
          onIndex={(index) => {
            setState({ ...state, index })
          }}
          state={state}
        />
      ) : null}
    </GalleryContext>
  )
}

const useOpenGallery = () => use(GalleryContext)

export { GalleryFrame, GalleryProvider, useOpenGallery }
export type { GalleryImage }
