import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useKeysShown } from '@/hooks/use-key-reveal'
import type { Shortcut } from '@/lib/shortcuts'

type ButtonProps = React.ComponentProps<typeof Button>

interface IconButtonProps extends Omit<ButtonProps, 'aria-label' | 'children'> {
  label: string
  shortcut?: Shortcut | undefined
  children?: ReactNode
}

const ShortcutKeys = ({ keys }: { keys: readonly string[] }) => (
  <KbdGroup>
    {keys.map((key) => (
      <Kbd key={key}>{key}</Kbd>
    ))}
  </KbdGroup>
)

const TooltipLabel = ({ label, shortcut }: { label: string; shortcut?: Shortcut | undefined }) => (
  <TooltipContent>
    <span>{label}</span>
    {shortcut === undefined ? null : <ShortcutKeys keys={shortcut.keys} />}
  </TooltipContent>
)

const IconButton = ({
  label,
  shortcut,
  children,
  variant = 'ghost',
  size = 'icon',
  ...props
}: IconButtonProps) => (
  <Tooltip>
    <TooltipTrigger render={<Button aria-label={label} size={size} variant={variant} {...props} />}>
      {shortcut === undefined ? (
        children
      ) : (
        // The icon's own box anchors its key, shown on its corner while ⌘ is held.
        <span className='relative inline-grid place-items-center'>
          {children}
          <span aria-hidden className='key-badge key-hint'>
            <Kbd>{shortcut.keys.join(' ')}</Kbd>
          </span>
        </span>
      )}
    </TooltipTrigger>
    <TooltipLabel label={label} shortcut={shortcut} />
  </Tooltip>
)

const Hint = ({ label, children }: { label: string; children: React.ReactElement }) => (
  <Tooltip>
    <TooltipTrigger render={children} />
    <TooltipLabel label={label} />
  </Tooltip>
)

/**
 * A text control's key, floating over it while ⌘ is held, so showing it moves nothing. With a
 * `label`, hovering opens the same tooltip with the label before the key.
 */
const KeyTip = ({
  keys,
  label,
  side = 'top',
  children,
}: {
  keys: readonly string[]
  label?: string | undefined
  side?: 'top' | 'bottom' | 'left'
  children: ReactElement
}) => {
  const isShown = useKeysShown()
  const [isHovered, setIsHovered] = useState(false)

  return (
    <Tooltip
      onOpenChange={(open) => {
        setIsHovered(open && label !== undefined)
      }}
      open={isShown || isHovered}
    >
      <TooltipTrigger render={children} />
      <TooltipContent side={side}>
        {isShown || label === undefined ? null : <span>{label}</span>}
        <ShortcutKeys keys={keys} />
      </TooltipContent>
    </Tooltip>
  )
}

export { Hint, IconButton, KeyTip, ShortcutKeys }
