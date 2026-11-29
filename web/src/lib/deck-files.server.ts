import { existsSync, readdirSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as v from 'valibot'
import { parse } from 'yaml'

import { deckExtrasSchema, deckSchema, pointFrontmatterSchema } from './deck-schema.ts'
import type { Deck, Point } from './deck-schema.ts'

const FRONTMATTER = /^---\n(?<yaml>[\s\S]*?)\n---\n?(?<body>[\s\S]*)$/u

const getDecksDir = () => process.env['REVIEW_DECKS_DIR'] ?? path.join(os.homedir(), 'review-decks')

const getDeckDir = (deck: string) => path.join(getDecksDir(), deck)

const listDecks = () =>
  readdirSync(getDecksDir(), { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() && existsSync(path.join(getDecksDir(), entry.name, 'deck.yaml')),
    )
    .map((entry) => entry.name)
    .toSorted()

const loadExtras = (deck: string) => {
  const file = path.join(getDeckDir(deck), 'extras.yaml')

  return v.parse(deckExtrasSchema, existsSync(file) ? parse(readFileSync(file, 'utf8')) : {})
}

const loadDeck = (deck: string): Deck => {
  const base = v.parse(
    deckSchema,
    parse(readFileSync(path.join(getDeckDir(deck), 'deck.yaml'), 'utf8')),
  )

  const extras = loadExtras(deck)

  return {
    ...base,
    sections: [...base.sections, ...extras.sections],
    order: [...base.order, ...extras.order],
  }
}

const parsePoint = (source: string): Point => {
  const match = FRONTMATTER.exec(source)

  if (!match?.groups) {
    throw new Error('point file has no frontmatter')
  }

  const frontmatter = v.parse(pointFrontmatterSchema, parse(match.groups['yaml'] ?? ''))

  return { ...frontmatter, prose: (match.groups['body'] ?? '').trim() }
}

const loadPoints = (deck: string) => {
  const { order } = loadDeck(deck)
  const folder = path.join(getDeckDir(deck), 'points')

  return order.map((id) => parsePoint(readFileSync(path.join(folder, `${id}.md`), 'utf8')))
}

export { getDeckDir, getDecksDir, listDecks, loadDeck, loadPoints, parsePoint }
