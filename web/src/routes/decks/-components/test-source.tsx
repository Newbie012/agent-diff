import { Hint } from '@/components/icon-button'
import type { LiveState } from '@/lib/live-schema'
import { placeThreads } from '@/lib/threads'
import type { PlacedThread } from '@/lib/threads'
import type { RenderedRow, RenderedSource } from '@/lib/view-types'

import { LineRow, LooseThreads, RowThreads } from './diff-row'
import type { FileSelection } from './diff-row'
import type { ThreadActions } from './line-thread'
import { useLineComments } from './use-line-comments'

interface TestSourceProps {
  deck: string
  point: string
  live: LiveState
  source: RenderedSource
}

interface SourceRowsProps {
  rows: RenderedRow[]
  offset: number
  selection: FileSelection
  byRow: Map<number, PlacedThread[]>
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}

interface SourceCodeProps {
  rows: RenderedRow[]
  selection: FileSelection
  byRow: Map<number, PlacedThread[]>
  deck: string
  live: LiveState
  revision: number
  actions: ThreadActions
}

const SourceRows = ({ rows, offset, selection, byRow, ...shared }: SourceRowsProps) =>
  rows.map((row, at) => {
    const index = offset + at

    return (
      <div className='contents' key={`${String(row.new)}-${row.code}`}>
        <LineRow index={index} row={row} selection={selection}>
          <span className='diff-sticky diff-at-old pe-3 text-end text-subtle tabular-nums select-none'>
            {row.new}
          </span>
        </LineRow>
        <RowThreads
          index={index}
          selection={selection}
          threads={byRow.get(index) ?? []}
          {...shared}
        />
      </div>
    )
  })

const SourceCode = ({ rows, ...rest }: SourceCodeProps) => (
  <div className='min-w-0 overflow-x-auto overscroll-x-contain py-2 font-mono text-xs/relaxed sm:text-sm/relaxed'>
    <div className='grid w-max min-w-full source-rows'>
      <SourceRows {...rest} offset={0} rows={rows} />
    </div>
  </div>
)

const TestSource = ({ deck, point, live, source }: TestSourceProps) => {
  const { revision, actions, forFile } = useLineComments({ deck, point, live })
  const name = source.path.split('/').at(-1) ?? source.path

  const { byRow, loose } = placeThreads(source.rows, {
    comments: live.comments.filter((comment) => comment.point === point),
    path: source.path,
    revision,
  })

  const shared = { deck, live, revision, actions }

  return (
    <section aria-label='Test source' className='grid grid-cols-1 border-y border-border'>
      <div className='flex border-b border-border bg-wash px-3 py-2 font-mono text-xs text-subtle'>
        <Hint label={source.path}>
          <span className='min-w-0 truncate tabular-nums'>{`${name}:${String(source.start)}`}</span>
        </Hint>
      </div>
      <SourceCode
        byRow={byRow}
        rows={source.rows}
        selection={forFile(source.path, source.path, source.rows)}
        {...shared}
      />
      <LooseThreads threads={loose} {...shared} />
    </section>
  )
}

export { TestSource }
