import { PreviewCard, PreviewCardContent } from '@/components/ui/preview-card'
import type { ShownHover } from '@/hooks/use-type-hover'
import type { TypeHover } from '@/lib/type-hover'

import { shortenDefinition, TypeHoverDocs } from './type-hover-docs'

interface TypeHoverCardProps {
  shown: ShownHover | null
  isOpen: boolean
  canJump: (path: string) => boolean
  onJump: (path: string, line: number) => void
  onEnter: () => void
  onLeave: () => void
  onClose: () => void
}

const Definition = ({
  definition,
  canJump,
  onJump: handleJump,
}: {
  definition: NonNullable<TypeHover['definition']>
  canJump: (path: string) => boolean
  onJump: (path: string, line: number) => void
}) => {
  const label = `${shortenDefinition(definition.path)}:${String(definition.line)}`

  return (
    <p
      className='m-0 truncate border-t border-border px-3 py-1.5 font-mono text-xs/5 text-subtle'
      title={`${definition.path}:${String(definition.line)}`}
    >
      {canJump(definition.path) ? (
        <button
          className='text-start break-all hover-text'
          onClick={() => {
            handleJump(definition.path, definition.line)
          }}
          type='button'
        >
          {label}
        </button>
      ) : (
        label
      )}
    </p>
  )
}

const TypeHoverBody = ({
  hover,
  canJump,
  onJump,
}: {
  hover: TypeHover
  canJump: (path: string) => boolean
  onJump: (path: string, line: number) => void
}) => (
  <div className='flex flex-col'>
    <pre
      className='m-0 px-3 py-2 font-mono text-xs/5 wrap-break-word whitespace-pre-wrap'
      dangerouslySetInnerHTML={{ __html: hover.html }}
    />
    <TypeHoverDocs hover={hover} />
    {hover.definition === null ? null : (
      <Definition canJump={canJump} definition={hover.definition} onJump={onJump} />
    )}
  </div>
)

const TypeHoverCard = ({
  shown,
  isOpen,
  canJump,
  onJump,
  onEnter: handleEnter,
  onLeave: handleLeave,
  onClose: handleClose,
}: TypeHoverCardProps) => (
  <PreviewCard
    onOpenChange={(open) => {
      if (!open) {
        handleClose()
      }
    }}
    open={isOpen}
  >
    {shown === null ? null : (
      <PreviewCardContent
        align='start'
        anchor={shown.anchor}
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        side='bottom'
        sideOffset={4}
        size='code'
      >
        <TypeHoverBody canJump={canJump} hover={shown.hover} onJump={onJump} />
      </PreviewCardContent>
    )}
  </PreviewCard>
)

export { TypeHoverCard }
