import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

import * as v from 'valibot'

import { AGENT_IDS, AGENTS, fillBin } from './agents.ts'
import type { AgentId } from './agents.ts'

/**
 * Which coding agents are installed, and the reviewer's choice among them. The choice lives in a
 * JSON file, not in the browser, because the server is what starts the agent:
 * `{ "agent": "codex", "headless": { "claude": "claudep -p …" }, "interactive": { … } }`.
 */
const DETECT_MS = 60_000
const DETECT_TIMEOUT_MS = 10_000
const JSON_INDENT = 2
const MARK = '@@agent '
const SH_FAMILY = new Set(['zsh', 'bash', 'sh', 'ksh', 'dash'])

/** Keyed by agent id; a key no agent has any more is kept and ignored. */
const commandsSchema = v.record(v.string(), v.string())

const configSchema = v.object({
  agent: v.optional(v.picklist(AGENT_IDS)),
  headless: v.optional(commandsSchema, {}),
  interactive: v.optional(commandsSchema, {}),
})

type AgentConfig = v.InferOutput<typeof configSchema>

const getConfigPath = () =>
  process.env['ADIFF_WEB_CONFIG'] ?? join(homedir(), '.config', 'adiff-web', 'config.json')

const readConfig = (): AgentConfig => {
  try {
    const parsed = v.safeParse(configSchema, JSON.parse(readFileSync(getConfigPath(), 'utf8')))

    return parsed.success ? parsed.output : { headless: {}, interactive: {} }
  } catch {
    return { headless: {}, interactive: {} }
  }
}

const writeConfig = (config: AgentConfig) => {
  const path = getConfigPath()
  const temporary = `${path}.${String(process.pid)}.tmp`

  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(temporary, `${JSON.stringify(config, null, JSON_INDENT)}\n`)
  renameSync(temporary, path)
}

/** The reviewer's own shell, interactive so its PATH and aliases are the ones they type with. */
const getShell = () => {
  const shell = process.env['SHELL'] ?? '/bin/zsh'

  return SH_FAMILY.has(basename(shell)) ? shell : '/bin/bash'
}

const runShell = async (script: string) => {
  const child = spawn(getShell(), ['-ic', script], {
    env: { ...process.env, TERM: 'dumb' },
    stdio: ['ignore', 'pipe', 'ignore'],
    signal: AbortSignal.timeout(DETECT_TIMEOUT_MS),
  })

  const chunks: Buffer[] = []

  child.stdout.on('data', (chunk: Buffer) => {
    chunks.push(chunk)
  })

  await once(child, 'close')

  return Buffer.concat(chunks).toString('utf8')
}

/** One shell for every name; `true` at the end so a missing last name is not a failure. */
const runDetect = async () => {
  const bins = AGENTS.flatMap((agent) => agent.bins)
  const script = `for n in ${bins.join(' ')}; do p=$(command -v "$n") && printf '${MARK}%s\\t%s\\n' "$n" "$p"; done; true`
  const found = new Map<string, string>()

  try {
    const stdout = await runShell(script)

    stdout
      .split('\n')
      .filter((line) => line.startsWith(MARK))
      .forEach((line) => {
        const [bin = '', path = ''] = line.slice(MARK.length).split('\t')

        found.set(bin, path.trim())
      })
  } catch {
    // A shell that fails to start finds nothing; the settings still list every agent.
  }

  return found
}

let detected: { at: number; found: Promise<Map<string, string>> } | null = null

/** Asked on every poll of the header, so the shell runs at most once a minute. */
const detectBins = () => {
  if (detected === null || Date.now() - detected.at > DETECT_MS) {
    detected = { at: Date.now(), found: runDetect() }
  }

  return detected.found
}

const getAgents = async () => {
  const found = await detectBins()
  const config = readConfig()

  const agents = AGENTS.map((agent) => {
    const bin = agent.bins.find((name) => found.has(name)) ?? null
    const fallback = bin ?? agent.bins[0] ?? agent.id

    return {
      id: agent.id,
      label: agent.label,
      bin,
      path: bin === null ? null : (found.get(bin) ?? null),
      isInstalled: bin !== null,
      headless: config.headless[agent.id] ?? fillBin(agent.headless, fallback),
      defaultHeadless: fillBin(agent.headless, fallback),
      interactive: config.interactive[agent.id] ?? fillBin(agent.interactive, fallback),
      defaultInteractive: fillBin(agent.interactive, fallback),
    }
  })

  const chosen =
    agents.find((agent) => agent.id === config.agent) ??
    agents.find((agent) => agent.isInstalled) ??
    agents[0]

  return { agents, chosen: chosen?.id ?? 'claude', configPath: getConfigPath() }
}

/** Drops the commands left as their default, so a later default reaches them. */
const withCommand = (
  commands: AgentConfig['headless'],
  id: AgentId,
  { command, fallback }: { command: string | undefined; fallback: string | undefined },
) => {
  const trimmed = command?.trim()
  const rest = Object.fromEntries(Object.entries(commands).filter(([key]) => key !== id))

  return trimmed === undefined || trimmed === '' || trimmed === fallback
    ? rest
    : { ...rest, [id]: trimmed }
}

/** Picks the agent, and sets its commands when given; an empty or default command clears one. */
const saveAgentConfig = async (change: {
  agent: AgentId
  headless?: string | undefined
  interactive?: string | undefined
}) => {
  const { agents } = await getAgents()
  const agent = agents.find((each) => each.id === change.agent)
  const config = readConfig()

  writeConfig({
    agent: change.agent,
    headless:
      change.headless === undefined
        ? config.headless
        : withCommand(config.headless, change.agent, {
            command: change.headless,
            fallback: agent?.defaultHeadless,
          }),
    interactive:
      change.interactive === undefined
        ? config.interactive
        : withCommand(config.interactive, change.agent, {
            command: change.interactive,
            fallback: agent?.defaultInteractive,
          }),
  })
}

type Agents = Awaited<ReturnType<typeof getAgents>>

export { getAgents, saveAgentConfig }
export type { Agents }
