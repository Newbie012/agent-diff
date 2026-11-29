import type { LiveState } from '@/lib/live-schema'
import type { PointView, RenderedCode } from '@/lib/view-types'

import { DiffFile } from './diff-file'
import { useLineComments } from './use-line-comments'

interface CodeBlockProps {
  deck: string
  view: PointView
  live: LiveState
  block: RenderedCode
  blockIndex: number
}

const CodeBlock = ({ deck, view, live, block, blockIndex }: CodeBlockProps) => {
  const { revision, actions, forFile } = useLineComments({ deck, point: view.id, live })

  return (
    <div className='grid grid-cols-1 gap-3'>
      {block.title === undefined ? null : (
        <p className='m-0 text-sm text-muted-foreground'>{block.title}</p>
      )}
      {block.files.map((file) => {
        const key = `${String(blockIndex)}:${file.path}`

        return (
          <DiffFile
            actions={actions}
            deck={deck}
            file={file}
            key={key}
            live={live}
            revision={revision}
            selection={forFile(key, file.path, file.rows)}
          />
        )
      })}
    </div>
  )
}

export { CodeBlock }
export { ReviewBlock } from './review-block'
