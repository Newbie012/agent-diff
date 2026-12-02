import { useIsPhone } from '@/hooks/use-is-phone'

import { CommentForm } from './comment-form'
import type { FileSelection } from './diff-row'
import { getNewCommentForm } from './new-comment-shared'
import { PhoneComment } from './phone-comment'
import { RoomPanel } from './room'

/**
 * The box for a new comment on the picked lines: under them on a wide screen, where it makes room
 * and then comes in, and leaves the same way; a card above the keyboard on a phone. What is typed
 * is kept per file and lines, so a diff redrawn by an agent's edits never empties it.
 */
const NewComment = ({ selection, isOpen }: { selection: FileSelection; isOpen: boolean }) => {
  const isPhone = useIsPhone()

  if (isPhone) {
    return <PhoneComment isOpen={isOpen} selection={selection} />
  }

  return (
    <RoomPanel isOpen={isOpen}>
      <div className='py-2'>
        <div className='sticky inset-s-3 thread-width rounded-lg border border-border bg-wash p-3'>
          <CommentForm {...getNewCommentForm(selection, selection.lines)} />
        </div>
      </div>
    </RoomPanel>
  )
}

export { NewComment }
