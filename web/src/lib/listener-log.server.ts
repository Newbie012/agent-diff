import { readFileSync } from 'node:fs'

import * as v from 'valibot'

/**
 * The last lines of a headless agent's output, as a person would read them. Each agent prints its
 * own JSON events; the shapes below are Claude Code's, Cursor's and Amp's (`assistant`, `result`),
 * Codex's (`item.*`), OpenCode's (`text`, `tool_use` with a `part`) and Gemini's (`message`,
 * `tool_use`). Any other JSON is dropped and any other text is shown as it is.
 */
const LOG_LINES = 12
const LINE_CHARS = 240
const TAIL_CHARS = 65_536

const looseInput = v.record(v.string(), v.unknown())

const partSchema = v.union([
  v.object({ type: v.literal('text'), text: v.string() }),
  v.object({ type: v.literal('tool_use'), name: v.string(), input: looseInput }),
  v.object({ type: v.string() }),
])

const codexItemSchema = v.variant('type', [
  v.object({ type: v.literal('agent_message'), text: v.string() }),
  v.object({ type: v.literal('command_execution'), command: v.string() }),
  v.object({
    type: v.literal('file_change'),
    changes: v.array(v.object({ path: v.string() })),
  }),
  v.object({ type: v.literal('error'), message: v.string() }),
])

const eventSchema = v.variant('type', [
  v.object({ type: v.literal('assistant'), message: v.object({ content: v.array(partSchema) }) }),
  v.object({
    type: v.literal('result'),
    subtype: v.optional(v.string(), ''),
    result: v.optional(v.string(), ''),
  }),
  v.object({ type: v.literal('item.started'), item: codexItemSchema }),
  v.object({ type: v.literal('item.completed'), item: codexItemSchema }),
  v.object({ type: v.literal('turn.failed'), error: v.object({ message: v.string() }) }),
  v.object({ type: v.literal('error'), message: v.optional(v.string(), 'error') }),
  v.object({ type: v.literal('text'), part: v.object({ text: v.string() }) }),
  v.object({
    type: v.literal('tool_use'),
    part: v.optional(
      v.object({ tool: v.string(), state: v.object({ input: v.optional(looseInput, {}) }) }),
    ),
    tool_name: v.optional(v.string()),
    parameters: v.optional(looseInput),
  }),
  v.object({
    type: v.literal('message'),
    role: v.string(),
    content: v.string(),
  }),
])

type AgentEvent = v.InferOutput<typeof eventSchema>

const clip = (text: string) => {
  const line = text.replaceAll(/\s+/gu, ' ').trim()

  return line.length > LINE_CHARS ? `${line.slice(0, LINE_CHARS - 1)}…` : line
}

const describeTool = ({ name, input }: { name: string; input: Record<string, unknown> }) => {
  const said =
    input['command'] ??
    input['filePath'] ??
    input['file_path'] ??
    input['pattern'] ??
    input['skill'] ??
    input['description']

  return clip(`${name}: ${typeof said === 'string' ? said : ''}`)
}

const sayCodexItem = (item: v.InferOutput<typeof codexItemSchema>, isDone: boolean) => {
  if (item.type === 'error') {
    return [clip(`Error: ${item.message}`)]
  }

  // A command shows when it starts, a message or an edit when it is done.
  if (item.type === 'command_execution') {
    return isDone ? [] : [clip(`Bash: ${item.command}`)]
  }

  if (!isDone) {
    return []
  }

  return item.type === 'agent_message'
    ? [clip(item.text)]
    : [clip(`Edit: ${item.changes.map((change) => change.path).join(', ')}`)]
}

const sayAssistant = (content: v.InferOutput<typeof partSchema>[]) =>
  content.flatMap((part) => {
    if ('text' in part) {
      return [clip(part.text)]
    }

    return 'input' in part ? [describeTool(part)] : []
  })

const sayError = (event: AgentEvent) => {
  if (event.type === 'turn.failed') {
    return [clip(`Error: ${event.error.message}`)]
  }

  return event.type === 'error' ? [clip(`Error: ${event.message}`)] : null
}

/** OpenCode's and Gemini's events; Gemini names its tool and input at the top. */
const sayOther = (event: AgentEvent) => {
  if (event.type === 'text') {
    return [clip(event.part.text)]
  }

  if (event.type === 'tool_use') {
    const name = event.part?.tool ?? event.tool_name ?? 'tool'

    return [describeTool({ name, input: event.part?.state.input ?? event.parameters ?? {} })]
  }

  return event.type === 'message' && event.role === 'assistant' ? [clip(event.content)] : []
}

const sayEvent = (event: AgentEvent): string[] => {
  if (event.type === 'assistant') {
    return sayAssistant(event.message.content)
  }

  if (event.type === 'result') {
    return [clip(`Finished: ${event.result || event.subtype}`)]
  }

  if (event.type === 'item.started' || event.type === 'item.completed') {
    return sayCodexItem(event.item, event.type === 'item.completed')
  }

  return sayError(event) ?? sayOther(event)
}

/** One line of the agent's output as a person would read it; stream-json events become words. */
const sayLine = (line: string): string[] => {
  let raw: unknown = null

  try {
    raw = JSON.parse(line)
  } catch {
    return [clip(line)]
  }

  const event = v.safeParse(eventSchema, raw)

  return event.success ? sayEvent(event.output) : []
}

/** The fields an agent's first events name its session by: Claude Code's, Cursor's and Gemini's
 * `session_id`, Codex's `thread_id` and OpenCode's `sessionID`. */
const SESSION_KEYS = ['session_id', 'thread_id', 'sessionID'] as const
const HEAD_CHARS = 65_536

const findSession = (line: string) => {
  try {
    const event = v.safeParse(looseInput, JSON.parse(line))

    if (!event.success) {
      return null
    }

    const found = SESSION_KEYS.map((key) => event.output[key]).find(
      (value) => typeof value === 'string' && value !== '',
    )

    return typeof found === 'string' ? found : null
  } catch {
    return null
  }
}

/** The session a headless run is in, from the first event of its log that names one. */
const readSessionId = (path: string) => {
  let text = ''

  try {
    text = readFileSync(path, 'utf8').slice(0, HEAD_CHARS)
  } catch {
    return null
  }

  for (const line of text.split('\n')) {
    const found = findSession(line)

    if (found !== null) {
      return found
    }
  }

  return null
}

const readLog = (path: string) => {
  let text = ''

  try {
    text = readFileSync(path, 'utf8').slice(-TAIL_CHARS)
  } catch {
    return []
  }

  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .flatMap((line) => sayLine(line))
    .filter((line) => line !== '')
    .slice(-LOG_LINES)
}

export { readLog, readSessionId }
