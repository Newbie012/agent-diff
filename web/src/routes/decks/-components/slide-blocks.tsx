import type { RenderedMedia, RenderedTake, RenderedWording } from '@/lib/block-types'
import type { LiveState } from '@/lib/live-schema'
import type { PointView, RenderedBlock, RenderedRecording } from '@/lib/view-types'

import { CodeBlock, ReviewBlock } from './code-block'
import { Markdown } from './markdown'
import { MediaBlock } from './media-block'
import { RecordingBlock } from './recording-block'
import { RecordingGrid } from './recording-grid'
import { StoryBlock } from './story-block'
import { WordingBlock } from './wording-block'

interface BlocksProps {
  deck: string
  view: PointView
  live: LiveState
  blocks: RenderedBlock[]
}

interface PlainBlockProps {
  deck: string
  block: RenderedMedia | RenderedTake | RenderedWording
}

const PlainBlock = ({ deck, block }: PlainBlockProps) => {
  if (block.kind === 'media') {
    return <MediaBlock block={block} deck={deck} />
  }

  if (block.kind === 'wording') {
    return <WordingBlock block={block} />
  }

  return (
    <Markdown className='border-s-2 border-foreground ps-3' deck={deck} text={block.markdown} />
  )
}

interface Placed {
  block: RenderedBlock
  index: number
}

type Run = Placed | { recordings: RenderedRecording[]; index: number }

const GRID_FROM = 3

const isRecording = (block: RenderedBlock): block is RenderedRecording => block.kind === 'recording'

const toRuns = (blocks: RenderedBlock[]): Run[] => {
  const isGrid = blocks.filter((block) => isRecording(block)).length >= GRID_FROM

  return blocks.reduce<Run[]>((runs, block, index) => {
    const last = runs.at(-1)

    if (!isGrid || !isRecording(block)) {
      return [...runs, { block, index }]
    }

    if (
      last !== undefined &&
      'recordings' in last &&
      last.index + last.recordings.length === index
    ) {
      last.recordings.push(block)

      return runs
    }

    return [...runs, { recordings: [block], index }]
  }, [])
}

const OneBlock = ({ deck, view, live, block, index }: Omit<BlocksProps, 'blocks'> & Placed) => {
  if (block.kind === 'code') {
    return <CodeBlock block={block} blockIndex={index} deck={deck} live={live} view={view} />
  }

  if (block.kind === 'review') {
    return <ReviewBlock stub={block} blockIndex={index} deck={deck} live={live} view={view} />
  }

  if (block.kind === 'story') {
    return <StoryBlock block={block} deck={deck} live={live} point={view.id} />
  }

  if (block.kind === 'recording') {
    return <RecordingBlock block={block} deck={deck} live={live} point={view.id} />
  }

  return <PlainBlock block={block} deck={deck} />
}

const getBlockKey = (block: RenderedBlock, index: number) => {
  if (block.kind === 'review') {
    return `review-${block.branch}`
  }

  if (block.kind === 'story') {
    return `story-${block.storyId}`
  }

  return block.kind === 'recording' ? `recording-${block.video}` : `${block.kind}-${String(index)}`
}

const Blocks = ({ deck, view, live, blocks }: BlocksProps) =>
  toRuns(blocks).map((run) =>
    'recordings' in run ? (
      <RecordingGrid
        blocks={run.recordings}
        deck={deck}
        key={`recordings-${run.recordings[0]?.video ?? String(run.index)}`}
        live={live}
        point={view.id}
      />
    ) : (
      <OneBlock
        block={run.block}
        deck={deck}
        index={run.index}
        key={getBlockKey(run.block, run.index)}
        live={live}
        view={view}
      />
    ),
  )

export { Blocks }
