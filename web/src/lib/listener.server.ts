import { spawn } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import * as v from 'valibot'

import type { Address } from './adiff.server.ts'
import { getAgents } from './agent-config.server.ts'
import { fillBin, findAgent, getHeadlessPrompt, quoteShell } from './agents.ts'
import type { AgentId } from './agents.ts'
import { readLog, readSessionId } from './listener-log.server.ts'
import { getAdiffRoot, getReviewKey } from './review-folder.server.ts'
import { getWorktree } from './worktree.server.ts'

/**
 * Whether an agent is listening to a review, and a headless agent the page starts when none is.
 * Adiff writes `{ "lookedAt": … }` to the review's watch.json each time an agent takes comments
 * (every half second while `adiff comment take --wait` waits) and each time it answers one, so a
 * write within LISTENING_MS is somebody listening.
 */
const LISTENING_MS = 5000

/**
 * How long a comment an agent took counts as one it is working on. Nothing tells the page the
 * agent is still alive while it works, so past this a taken comment with no answer is left as it is.
 */
const WORKING_MS = 1_800_000
const JSON_INDENT = 2

/** What tells an agent it runs inside another; the one the page starts runs on its own. */
const NESTED_PREFIXES = ['CLAUDE', 'CODEX_SANDBOX']

const NESTED_NAMES = new Set([
  'AI_AGENT',
  'AMP_THREAD_ID',
  'CODEX_CI',
  'CODEX_THREAD_ID',
  'CURSOR_AGENT',
  'GEMINI_CLI',
  'OPENCODE',
])

const watchSchema = v.object({ lookedAt: v.string() })
const stateSchema = v.object({ taken: v.optional(v.record(v.string(), v.string()), {}) })

const runSchema = v.object({
  pid: v.number(),
  worktree: v.string(),
  agent: v.optional(v.string()),
  command: v.string(),
  startedAt: v.string(),
  stoppedAt: v.nullable(v.string()),
})

type RunRecord = v.InferOutput<typeof runSchema>
type RunState = 'running' | 'stopped' | 'ended'

const getRunsDir = () => process.env['ADIFF_WEB_RUNS'] ?? join(process.cwd(), '.runs')

const readJson = <Schema extends v.GenericSchema>(schema: Schema, path: string) => {
  try {
    const parsed = v.safeParse(schema, JSON.parse(readFileSync(path, 'utf8')))

    return parsed.success ? parsed.output : null
  } catch {
    return null
  }
}

/** A look from before the headless agent was stopped was that agent's, and it is gone. */
const isListening = (key: string, stoppedAt: string | null | undefined) => {
  const watch = readJson(watchSchema, join(getAdiffRoot(), 'branches', key, 'watch.json'))
  const at = watch === null ? Number.NaN : Date.parse(watch.lookedAt)
  const stopped = stoppedAt === null || stoppedAt === undefined ? 0 : Date.parse(stoppedAt)

  return !Number.isNaN(at) && at > stopped && Date.now() - at < LISTENING_MS
}

/**
 * The comments an agent took lately, by id. While it works on one it does not wait on adiff, so
 * watch.json goes quiet although the agent is there.
 */
const getTakenLately = (key: string, stoppedAt: string | null | undefined) => {
  const state = readJson(stateSchema, join(getAdiffRoot(), 'branches', key, 'state.json'))
  const stopped = stoppedAt === null || stoppedAt === undefined ? 0 : Date.parse(stoppedAt)

  return Object.entries(state?.taken ?? {})
    .filter(([, at]) => Date.parse(at) > stopped && Date.now() - Date.parse(at) < WORKING_MS)
    .map(([id]) => id)
}

const runPath = (key: string) => join(getRunsDir(), `${key}.json`)

const logPath = (key: string) => join(getRunsDir(), `${key}.log`)

const readRun = (key: string): RunRecord | null => readJson(runSchema, runPath(key))

const writeRun = (key: string, run: RunRecord) => {
  mkdirSync(getRunsDir(), { recursive: true })
  writeFileSync(runPath(key), JSON.stringify(run, null, JSON_INDENT))
}

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0)

    return true
  } catch {
    return false
  }
}

const getRunState = (run: RunRecord): RunState => {
  if (isAlive(run.pid)) {
    return 'running'
  }

  return run.stoppedAt === null ? 'ended' : 'stopped'
}

/** The command that reopens a run's session interactively, or null when it cannot be resumed. */
const getResume = (
  run: RunRecord,
  agents: readonly { id: string; bin: string | null }[],
  log: string,
) => {
  const template = findAgent(run.agent ?? '')?.resume
  const bin = agents.find((agent) => agent.id === run.agent)?.bin ?? null
  const session = template === undefined || bin === null ? null : readSessionId(log)

  return template === undefined || bin === null || session === null
    ? null
    : fillBin(template, bin).replaceAll('{id}', quoteShell(session))
}

const getListener = async (address: Address) => {
  const key = getReviewKey(address)
  const run = readRun(key)
  const agents = await getAgents()

  return {
    isListening: isListening(key, run?.stoppedAt),
    takenLately: getTakenLately(key, run?.stoppedAt),
    ...agents,
    worktree: getWorktree(address),
    run:
      run === null
        ? null
        : {
            state: getRunState(run),
            agent: findAgent(run.agent ?? '')?.label ?? 'agent',
            command: run.command,
            startedAt: run.startedAt,
            lines: readLog(logPath(key)),
            resume: getResume(run, agents.agents, logPath(key)),
          },
  }
}

const isNested = (name: string) =>
  NESTED_NAMES.has(name) || NESTED_PREFIXES.some((prefix) => name.startsWith(prefix))

/**
 * The agent starts in an interactive shell, which runs the reviewer's rc files. oh-my-zsh may then
 * ask whether to update, and a headless agent has nobody to answer, so it is told not to ask.
 */
const NO_SHELL_PROMPTS = { DISABLE_AUTO_UPDATE: 'true', DISABLE_UPDATE_PROMPT: 'true' }

/** This server's environment, less what would make the new agent think it runs inside another. */
const getCleanEnv = (prompt: string) => {
  const env: Record<string, string> = { ADIFF_PROMPT: prompt }

  Object.entries(process.env).forEach(([name, value]) => {
    if (value !== undefined && !isNested(name)) {
      env[name] = value
    }
  })

  return { ...env, ...NO_SHELL_PROMPTS }
}

class ListenerRefusedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ListenerRefusedError'
  }
}

type Listener = Awaited<ReturnType<typeof getListener>>

const refuseBusy = (now: Listener, branch: string) => {
  if (now.run?.state === 'running') {
    throw new ListenerRefusedError(`A headless ${now.run.agent} is already answering this review`)
  }

  if (now.isListening) {
    throw new ListenerRefusedError('An agent is already listening to this review')
  }

  if (now.worktree === null || !existsSync(now.worktree)) {
    throw new ListenerRefusedError(`${branch} is not checked out in any worktree`)
  }

  return now.worktree
}

const getStartable = async (address: Address, agentId: AgentId | undefined) => {
  const now = await getListener(address)
  const worktree = refuseBusy(now, address.branch)
  const agent = now.agents.find((each) => each.id === (agentId ?? now.chosen))

  if (agent === undefined) {
    throw new ListenerRefusedError('No such agent')
  }

  // A command of the reviewer's own may run something detection does not look for.
  if (!agent.isInstalled && agent.headless === agent.defaultHeadless) {
    throw new ListenerRefusedError(`${agent.label} is not installed`)
  }

  return { worktree, agent }
}

let isStarting = false

/**
 * The command runs in an interactive shell, so aliases such as claudep work, and leads its own
 * process group, so stopping it stops the agent and its adiff wait. The prompt comes in as a
 * variable, never as text for the shell to parse.
 */
const spawnAgent = (
  command: string,
  { worktree, prompt, key }: { worktree: string; prompt: string; key: string },
) => {
  mkdirSync(getRunsDir(), { recursive: true })

  const log = openSync(logPath(key), 'w')

  const child = spawn(process.env['SHELL'] ?? '/bin/zsh', ['-ic', `${command} "$ADIFF_PROMPT"`], {
    cwd: worktree,
    detached: true,
    env: getCleanEnv(prompt),
    stdio: ['ignore', log, log],
  })

  closeSync(log)
  child.unref()

  if (child.pid === undefined) {
    throw new ListenerRefusedError(`Could not start ${command}`)
  }

  return child.pid
}

const launch = async (address: Address, agentId: AgentId | undefined) => {
  const key = getReviewKey(address)
  const { worktree, agent } = await getStartable(address, agentId)
  const command = agent.headless
  const prompt = getHeadlessPrompt(worktree, address.branch)
  const pid = spawnAgent(command, { worktree, prompt, key })
  const startedAt = new Date().toISOString()

  writeRun(key, { pid, worktree, agent: agent.id, command, startedAt, stoppedAt: null })
}

/** One start at a time, so two clicks can never both pass the checks. */
const startListener = async (address: Address, agentId: AgentId | undefined) => {
  if (isStarting) {
    throw new ListenerRefusedError('An agent is already starting')
  }

  isStarting = true

  try {
    await launch(address, agentId)
  } finally {
    isStarting = false
  }
}

const stopListener = (address: Address) => {
  const key = getReviewKey(address)
  const run = readRun(key)

  if (run === null || !isAlive(run.pid)) {
    return
  }

  try {
    process.kill(-run.pid, 'SIGTERM')
  } catch {
    process.kill(run.pid, 'SIGTERM')
  }

  writeRun(key, { ...run, stoppedAt: new Date().toISOString() })
}

export { getListener, ListenerRefusedError, startListener, stopListener }
