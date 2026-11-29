import { RotateCw } from 'lucide-react'

import { IconButton } from '@/components/icon-button'
import { useNewBuild } from '@/hooks/use-new-build'

const NewBuildNotice = () => {
  const isStale = useNewBuild()

  if (!isStale) {
    return null
  }

  return (
    <div className='pointer-events-none fixed inset-x-0 top-18 z-50 flex justify-center'>
      <output className='pointer-events-auto flex animate-enter items-center gap-2 rounded-lg border border-border bg-popover py-1 ps-3 pe-1 text-sm text-popover-foreground shadow-md'>
        A new version is ready
        <IconButton
          label='Reload'
          onClick={() => {
            globalThis.location.reload()
          }}
          size='icon-sm'
        >
          <RotateCw />
        </IconButton>
      </output>
    </div>
  )
}

export { NewBuildNotice }
