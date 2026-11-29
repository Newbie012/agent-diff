import type { RenderedWording, WordSegment } from '@/lib/block-types'

const Segment = ({ segment }: { segment: WordSegment }) => {
  if (segment.op === 'del') {
    return <del className='text-sign-del decoration-sign-del'>{segment.text}</del>
  }

  if (segment.op === 'add') {
    return (
      <ins className='rounded-sm bg-line-add px-0.5 text-sign-add no-underline'>{segment.text}</ins>
    )
  }

  return <span className='text-subtle'>{segment.text}</span>
}

const WordingBlock = ({ block }: { block: RenderedWording }) => (
  <div className='grid grid-cols-1 gap-3'>
    {block.title === undefined ? null : (
      <p className='m-0 text-sm text-muted-foreground'>{block.title}</p>
    )}
    <ul className='m-0 list-none overflow-hidden rounded-md border border-border p-0'>
      {block.rows.map((row, index) => (
        <li
          className='flex flex-col gap-0.5 border-b border-border px-3 py-2 transition-colors duration-150 ease-out last:border-b-0 hover:bg-row-hover sm:flex-row sm:gap-3'
          key={`${String(index)}-${row.label ?? ''}`}
        >
          {row.label === undefined ? null : (
            <span className='shrink-0 text-xs/6 text-subtle tabular-nums sm:w-20'>{row.label}</span>
          )}
          <p className='m-0 min-w-0 text-sm/6 wrap-break-word'>
            {row.segments.map((segment, segmentIndex) => (
              <Segment key={`${String(segmentIndex)}-${segment.op}`} segment={segment} />
            ))}
          </p>
        </li>
      ))}
    </ul>
  </div>
)

export { WordingBlock }
