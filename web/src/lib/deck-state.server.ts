import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import * as v from 'valibot'

import { getDeckDir } from './deck-files.server.ts'
import { answerSchema, commentSchema, statusSchema } from './live-schema.ts'
import type { Answer, Comment, LiveState, NewComment, Status } from './live-schema.ts'

const ID_LENGTH = 8
const UPLOAD_ID_LENGTH = 12
const JSON_INDENT = 2
const NOW_KEY = '_now'

const EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
} as const

const readJson = (file: string, fallback: unknown): unknown => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as unknown
  } catch {
    return fallback
  }
}

const writeJson = (file: string, value: unknown) => {
  writeFileSync(file, `${JSON.stringify(value, null, JSON_INDENT)}\n`)
}

const getFile = (deck: string, name: string) => path.join(getDeckDir(deck), name)

const getComments = (deck: string) =>
  v.parse(v.array(commentSchema), readJson(getFile(deck, 'comments.json'), []))

const getAnswers = (deck: string) =>
  v.parse(v.record(v.string(), answerSchema), readJson(getFile(deck, 'answers.json'), {}))

const getStatusFile = (deck: string) =>
  v.parse(v.record(v.string(), v.unknown()), readJson(getFile(deck, 'status.json'), {}))

const getStatuses = (deck: string) =>
  Object.fromEntries(
    Object.entries(getStatusFile(deck)).flatMap(([id, value]): [string, Status][] => {
      const parsed = v.safeParse(statusSchema, value)

      return id === NOW_KEY || !parsed.success ? [] : [[id, parsed.output]]
    }),
  )

const getTask = (deck: string) => {
  const parsed = v.safeParse(v.object({ text: v.string() }), getStatusFile(deck)[NOW_KEY])

  return parsed.success ? parsed.output.text : ''
}

const getSeen = (deck: string) => {
  const parsed = v.safeParse(
    v.object({ comments: v.array(v.string()) }),
    readJson(getFile(deck, '.rdeck-cursor.json'), {}),
  )

  return parsed.success ? parsed.output.comments : []
}

const getRevisions = (deck: string) => {
  const parsed = v.safeParse(
    v.record(v.string(), v.array(v.unknown())),
    readJson(getFile(deck, 'revisions/index.json'), {}),
  )

  if (!parsed.success) {
    return {}
  }

  return Object.fromEntries(Object.entries(parsed.output).map(([id, list]) => [id, list.length]))
}

const getStamp = (deck: string) =>
  ['deck.yaml', 'points']
    .map((name) => getFile(deck, name))
    .filter((file) => existsSync(file))
    .map((file) => statSync(file).mtimeMs)
    .join('-')

const getLiveState = (deck: string): LiveState => ({
  comments: getComments(deck),
  answers: getAnswers(deck),
  statuses: getStatuses(deck),
  task: getTask(deck),
  seen: getSeen(deck),
  revisions: getRevisions(deck),
  stamp: getStamp(deck),
})

const addComment = ({ deck, ...data }: NewComment & { deck: string }) => {
  const comment: Comment = {
    ...data,
    id: randomUUID().replaceAll('-', '').slice(0, ID_LENGTH),
    author: 'you',
    at: new Date().toISOString(),
  }

  writeJson(getFile(deck, 'comments.json'), [...getComments(deck), comment])

  return comment
}

const setResolved = (deck: string, id: string, resolved: boolean) => {
  const comments = getComments(deck)
  const target = comments.find((comment) => comment.id === id)

  if (!target) {
    throw new Error(`no comment ${id}`)
  }

  target.resolved = resolved
  writeJson(getFile(deck, 'comments.json'), comments)
}

const putAnswer = (deck: string, point: string, answer: Answer) => {
  writeJson(getFile(deck, 'answers.json'), { ...getAnswers(deck), [point]: answer })
}

const saveUpload = (deck: string, type: keyof typeof EXTENSIONS, data: string) => {
  const folder = getFile(deck, 'media/uploads')
  const name = `${randomUUID().replaceAll('-', '').slice(0, UPLOAD_ID_LENGTH)}.${EXTENSIONS[type]}`

  mkdirSync(folder, { recursive: true })
  writeFileSync(path.join(folder, name), Buffer.from(data, 'base64'))

  return `media/uploads/${name}`
}

export { addComment, getLiveState, putAnswer, saveUpload, setResolved }
