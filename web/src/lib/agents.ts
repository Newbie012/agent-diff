/**
 * The coding agents the review page can hand a review to. Each runs headless from a command the
 * prompt is appended to, so the prompt always goes last, and starts interactive from another for
 * the reviewer to paste into a terminal. The page detects which are installed by `bins`.
 */
const AGENT_IDS = ['claude', 'codex', 'opencode', 'cursor', 'gemini', 'amp'] as const

type AgentId = (typeof AGENT_IDS)[number]

interface AgentSpec {
  id: AgentId
  label: string
  /** The executables that mean it is installed, in order; the first found runs it. */
  bins: string[]
  /** Headless, printing its events as JSON lines; `{bin}` is the executable found. */
  headless: string
  /** Interactive, in a terminal; the prompt is appended. */
  interactive: string
  /**
   * Interactive again, in the session a headless run left: `{id}` is the session its log names.
   * The prompt is appended. Without it, taking a run over starts a fresh session.
   */
  resume?: string
}

const AGENTS: AgentSpec[] = [
  {
    id: 'claude',
    label: 'Claude Code',
    bins: ['claude'],
    headless:
      "{bin} -p --allowedTools 'Bash(adiff:*)' --permission-mode acceptEdits --output-format stream-json --verbose",
    interactive: '{bin}',
    resume: '{bin} --resume {id}',
  },
  {
    id: 'codex',
    label: 'Codex',
    bins: ['codex'],
    headless:
      '{bin} exec --json --sandbox workspace-write --add-dir ~/.adiff --skip-git-repo-check',
    interactive: '{bin} --sandbox workspace-write --add-dir ~/.adiff',
    resume: '{bin} resume --sandbox workspace-write --add-dir ~/.adiff {id}',
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    bins: ['opencode'],
    headless: '{bin} run --format json',
    interactive: '{bin} --prompt',
    resume: '{bin} --session {id} --prompt',
  },
  {
    id: 'cursor',
    label: 'Cursor Agent',
    bins: ['cursor-agent'],
    headless: '{bin} -p --force --output-format stream-json',
    interactive: '{bin}',
    resume: '{bin} --resume {id}',
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    bins: ['gemini'],
    headless: '{bin} --yolo --output-format stream-json -p',
    interactive: '{bin} -i',
  },
  {
    id: 'amp',
    label: 'Amp',
    bins: ['amp'],
    headless: '{bin} --dangerously-allow-all --stream-json -x',
    interactive: '{bin}',
  },
]

const findAgent = (id: string) => AGENTS.find((agent) => agent.id === id)

const fillBin = (template: string, bin: string) => template.replaceAll('{bin}', bin)

/** Single quotes for a POSIX shell: nothing inside them is parsed. */
const quoteShell = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`

/**
 * What an agent the reviewer talks to does with a review. It listens in the background with
 * `comment take --wait`, which ends early only for a comment the agent has not been handed,
 * so the agent wakes for news instead of every five minutes.
 */
const getListenSteps = (worktree: string) => [
  `1. Run \`adiff comment take --worktree ${quoteShell(worktree)}\` once. It hands you every comment still owed an answer.`,
  `2. Run \`adiff comment take --worktree ${quoteShell(worktree)} --wait 6900\` in the background (in Claude Code: Bash with run_in_background and timeout 7200000). It returns when there is a comment you have not been handed. Never poll it on a timer, and keep only one running.`,
  `3. For each comment you are handed, do what it asks in ${worktree}, then answer it by id with \`adiff comment answer --worktree ${worktree} --id <id> --body "…"\`, saying what you changed. If the comment is unclear or asks for something you cannot do there, answer with your question instead.`,
  '4. When the background wait returns, start it again before you handle what it returned, and go back to step 3. An empty answer means only that the wait ran out: start it again and say nothing.',
]

/** What a headless run does with a review: it waits in the foreground, so it can stop by itself. */
const getLoopSteps = (worktree: string) => [
  `1. Run \`adiff comment take --worktree ${worktree} --wait 300\` in the foreground. It waits up to five minutes for the reviewer, so if your shell tool has a timeout, give it at least 10 minutes. Never run it in the background.`,
  `2. For each comment it hands you, do what it asks in ${worktree}, then answer it by id with \`adiff comment answer --worktree ${worktree} --id <id> --body "…"\`, saying what you changed. If the comment is unclear or asks for something you cannot do there, answer with your question instead.`,
  '3. Go back to step 1.',
]

/** For a headless agent nobody watches: it has to stop by itself. */
const getHeadlessPrompt = (worktree: string, branch: string) =>
  [
    `You were started headless from the adiff review page to answer the review of ${branch}, in ${worktree}.`,
    'Nobody is at this session: the reviewer reads your answers in adiff, so every word for them goes into an answer.',
    'Use the adiff skill if you have one. Work in a loop:',
    ...getLoopSteps(worktree),
    `Stop only when the review is done: three waits in a row came back empty and \`adiff comment list --worktree ${worktree}\` shows no comment still waiting on you.`,
    'Do not push, do not open pull requests, and do not touch any other worktree. Before you stop, say in one line why you stopped.',
  ].join('\n')

/** For an agent the reviewer already talks to: it joins the review and keeps listening. */
const getConnectPrompt = (worktree: string, branch: string) =>
  [
    `I am reviewing ${branch} in the adiff review page, and my comments reach you through adiff. The branch is checked out in ${worktree}.`,
    'Use the adiff skill if you have one. Listen to the review in a loop:',
    ...getListenSteps(worktree),
    'Keep listening until I say the review is done. Do not push or open pull requests unless I ask.',
  ].join('\n')

/** For the session a headless run left, now open in the reviewer's terminal. */
const getTakeOverPrompt = (worktree: string, branch: string) =>
  [
    `I stopped your headless run and took this session over in my terminal. Carry on answering the review of ${branch} in ${worktree}, as before:`,
    ...getListenSteps(worktree),
    'Keep listening until I say the review is done. Do not push or open pull requests unless I ask.',
  ].join('\n')

/**
 * A line to paste into a terminal that reopens a headless run's session there, told to carry on.
 * `resume` is the agent's resume command with the session filled in; without one, the agent
 * starts a fresh session that joins the review.
 */
const getResumeCommand = ({
  resume,
  interactive,
  worktree,
  branch,
}: {
  resume: string | null
  interactive: string
  worktree: string
  branch: string
}) =>
  resume === null
    ? getTerminalCommand(interactive, worktree, branch)
    : `cd ${quoteShell(worktree)} && ${resume} ${quoteShell(getTakeOverPrompt(worktree, branch))}`

/** A line to paste into a terminal: it opens the agent in the worktree, already listening. */
const getTerminalCommand = (interactive: string, worktree: string, branch: string) =>
  `cd ${quoteShell(worktree)} && ${interactive} ${quoteShell(getConnectPrompt(worktree, branch))}`

export {
  AGENT_IDS,
  AGENTS,
  fillBin,
  findAgent,
  getConnectPrompt,
  getHeadlessPrompt,
  getResumeCommand,
  getTerminalCommand,
  quoteShell,
}

export type { AgentId, AgentSpec }
