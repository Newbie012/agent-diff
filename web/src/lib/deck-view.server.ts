import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { getDeckDir, loadDeck, loadPoints, parsePoint } from './deck-files.server.ts'
import type { Block, CodeBlock, Deck, Option, Point, ReviewBlock } from './deck-schema.ts'
import { getCodeDiff } from './diff.server.ts'
import { toRendered } from './highlight.server.ts'
import { toRecording } from './recording.server.ts'
import { keptOutline, startOutline, toAddress } from './review.server.ts'
import type { DeckSummary, OptionView, PointView, RenderedBlock } from './view-types.ts'
import { toWordingRow } from './word-diff.ts'

const toRepo = (deck: Deck) => ({ root: deck.repo, worktrees: deck.worktrees })

const getSectionMeta = (deck: Deck, section: string) => {
  const match = deck.sections.find((candidate) => candidate.id === section)

  return { title: match?.title ?? section, domain: match?.domain ?? section }
}

const getDeckSummary = (name: string): DeckSummary => {
  const deck = loadDeck(name)

  return {
    name,
    title: deck.title,
    points: loadPoints(name).map((point) => ({
      id: point.id,
      num: point.num,
      title: point.title,
      short: point.short ?? point.title,
      section: point.section,
      domain: getSectionMeta(deck, point.section).domain,
      hasOptions: point.options.length > 0,
    })),
  }
}

const toCodeBlock = (deck: Deck, block: CodeBlock): RenderedBlock => ({
  kind: 'code',
  title: block.title,
  summary: block.summary,
  files: getCodeDiff(toRepo(deck), block).map((diff) => toRendered(diff)),
})

const toReviewStub = (deck: Deck, block: ReviewBlock): RenderedBlock => {
  const address = toAddress(deck, block)
  const kept = keptOutline(address)

  // A slide the router reloads reads the review only when the server holds no current outline.
  if (kept === null) {
    startOutline(address, block)
  }

  return { kind: 'review', title: block.title, branch: block.branch, outline: kept }
}

const toDiffBlock = (deck: Deck, block: CodeBlock | ReviewBlock): RenderedBlock =>
  block.kind === 'code' ? toCodeBlock(deck, block) : toReviewStub(deck, block)

interface DeckContext {
  deck: Deck
  dir: string
}

const toBlock = ({ deck, dir }: DeckContext, block: Block): RenderedBlock => {
  if (block.kind === 'code' || block.kind === 'review') {
    return toDiffBlock(deck, block)
  }

  if (block.kind === 'media') {
    return {
      kind: 'media',
      title: block.title,
      shots: block.shots.map((shot) => ({ ...shot, width: shot.width, story: shot.story })),
    }
  }

  if (block.kind === 'wording') {
    return {
      kind: 'wording',
      title: block.title,
      rows: block.rows.map((row) => toWordingRow(row)),
    }
  }

  if (block.kind === 'recording') {
    return toRecording(block, deck.repo, dir)
  }

  return block
}

const toOption = (context: DeckContext, option: Option): OptionView => ({
  value: option.value,
  label: option.label,
  hint: option.hint,
  recommended: option.recommended,
  blocks: option.blocks?.map((block) => toBlock(context, block)),
})

const toView = (context: DeckContext, point: Point, stamp: string): PointView => ({
  id: point.id,
  stamp,
  num: point.num,
  title: point.title,
  section: point.section,
  sectionTitle: getSectionMeta(context.deck, point.section).title,
  prose: point.prose,
  options: point.options.map((option) => toOption(context, option)),
  notePlaceholder: point.notePlaceholder,
  blocks: point.blocks.map((block) => toBlock(context, block)),
})

const getMtime = (file: string) => (existsSync(file) ? String(statSync(file).mtimeMs) : '')

const getPointBlocks = (point: Point) => [
  ...point.blocks,
  ...point.options.flatMap((option) => option.blocks ?? []),
]

const getRecordingFiles = (point: Point, repo: string) =>
  getPointBlocks(point).flatMap((block) =>
    block.kind === 'recording' ? [path.join(block.worktree ?? repo, block.file)] : [],
  )

const getPointStamp = (name: string, id: string) => {
  const file = path.join(getDeckDir(name), 'points', `${id}.md`)

  try {
    const deck = loadDeck(name)
    const point = parsePoint(readFileSync(file, 'utf8'))
    const mtimes = [file, ...getRecordingFiles(point, deck.repo)].map((source) => getMtime(source))

    return mtimes.join('-')
  } catch {
    return null
  }
}

const getPointView = (name: string, id: string): PointView | null => {
  const deck = loadDeck(name)
  const point = loadPoints(name).find((candidate) => candidate.id === id)

  return point
    ? toView({ deck, dir: getDeckDir(name) }, point, getPointStamp(name, id) ?? '')
    : null
}

export { getDeckSummary, getPointStamp, getPointView }
