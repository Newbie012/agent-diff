import { LoaderCircle, X } from 'lucide-react'

import { IconButton } from '@/components/icon-button'
import { cn } from '@/lib/utils'

import type { Attachment } from './use-composer'

interface ComposerAttachmentsProps {
  attachments: Attachment[]
  onRemove: (id: string) => void
}

const ComposerAttachments = ({ attachments, onRemove: handleRemove }: ComposerAttachmentsProps) => {
  if (attachments.length === 0) {
    return null
  }

  return (
    <ul aria-label='Attached screenshots' className='m-0 flex list-none flex-wrap gap-2 p-0'>
      {attachments.map((attachment) => (
        <li className='relative size-14 animate-enter' key={attachment.id}>
          <img
            alt='Pasted screenshot'
            className={cn(
              'size-14 rounded-md border border-border object-cover',
              attachment.path === null && 'opacity-50',
              attachment.hasFailed && 'border-sign-del',
            )}
            src={attachment.preview}
          />
          {attachment.path === null && !attachment.hasFailed ? (
            <LoaderCircle
              aria-label='Uploading'
              className='absolute inset-0 m-auto size-4 animate-spin text-foreground'
            />
          ) : null}
          <span className='absolute -inset-e-2 -top-2'>
            <IconButton
              label='Remove screenshot'
              onClick={() => {
                handleRemove(attachment.id)
              }}
              size='icon-xs'
              type='button'
              variant='outline'
            >
              <X />
            </IconButton>
          </span>
        </li>
      ))}
    </ul>
  )
}

export { ComposerAttachments }
