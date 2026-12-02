import { RotateCw, X } from 'lucide-react'
import { useState } from 'react'

import { IconButton } from '@/components/icon-button'
import { useNewBuild } from '@/hooks/use-new-build'

/**
 * Says a new build is served, with a reload and a way to put it away. It sits under any sheet's
 * backdrop, and on a phone above the floating bar, clear of the header's counts.
 */
const NewBuildNotice = () => {
  const isStale = useNewBuild()
  const [isDismissed, setIsDismissed] = useState(false)

  if (!isStale || isDismissed) {
    return null
  }

  return (
    <div className='pointer-events-none fixed inset-x-0 build-spot z-15 flex justify-center'>
      <output className='pointer-events-auto flex animate-enter items-center gap-0.5 rounded-lg border border-border bg-popover py-1 ps-3 pe-1 text-sm text-popover-foreground shadow-md max-md:rounded-2xl max-md:ps-4'>
        <span className='me-1.5'>A new version is ready</span>
        <IconButton
          label='Reload'
          onClick={() => {
            globalThis.location.reload()
          }}
          size='icon-tap'
        >
          <RotateCw />
        </IconButton>
        <IconButton
          label='Dismiss'
          onClick={() => {
            setIsDismissed(true)
          }}
          size='icon-tap'
        >
          <X />
        </IconButton>
      </output>
    </div>
  )
}

export { NewBuildNotice }
