import type { ReactNode } from 'react'

import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'

interface RoomEnterProps {
  isNew: boolean
  onEntered: () => void
  children: ReactNode
}

const RoomPanel = ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) => (
  <Collapsible open={isOpen}>
    <CollapsibleContent variant='room'>
      <div className='room-content'>{children}</div>
    </CollapsibleContent>
  </Collapsible>
)

const RoomEnter = ({ isNew, onEntered: handleEntered, children }: RoomEnterProps) => (
  <div
    className='room-enter'
    data-new={isNew}
    onAnimationEnd={(event) => {
      if (event.target === event.currentTarget.firstElementChild?.firstElementChild) {
        handleEntered()
      }
    }}
  >
    <div>
      <div>{children}</div>
    </div>
  </div>
)

export { RoomEnter, RoomPanel }
