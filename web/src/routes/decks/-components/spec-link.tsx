import { SquareArrowOutUpRight } from 'lucide-react'

import { IconButton } from '@/components/icon-button'
import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { EDITOR_NAMES, getEditorLink, getFolderLink, openInEditor } from '@/lib/editor-link'
import type { RenderedRecording } from '@/lib/view-types'

const SpecLink = ({ block }: { block: RenderedRecording }) => {
  const { editor } = useReviewPrefs()
  const line = block.source?.start ?? 1

  const href = getEditorLink(
    { worktree: block.worktree, path: block.file, isDeleted: false, editor },
    line,
  )

  if (href === null) {
    return null
  }

  const label = `Open ${block.spec}:${String(line)} in ${EDITOR_NAMES[editor]}`

  return (
    <IconButton
      label={label}
      nativeButton={false}
      render={
        <a
          aria-label={label}
          href={href}
          onClick={(event) => {
            event.preventDefault()
            openInEditor(href, getFolderLink(block.worktree, editor))
          }}
          rel='noopener'
        />
      }
      size='icon-xs'
    >
      <SquareArrowOutUpRight />
    </IconButton>
  )
}

export { SpecLink }
