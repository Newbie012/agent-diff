---
name: adiff-web
description: The adiff review page in the browser. Use when the user wants to review a worktree's diff in the browser instead of the adiff terminal, when you hand work over for review and want to give them a link, when the page is down or slow, or when the user asks for a headless agent (Claude Code, Codex, OpenCode, Cursor, Gemini, Amp) to answer a review nobody is listening to.
---

# adiff-web

The page shows a branch's review in the browser the way the adiff terminal does: the file tree on
the left, the open file's diff on the right, and line comments that reach you through
`adiff comment take`. It reads everything through `adiff`, so the terminal and the page show one
review. Collect and answer comments as the `adiff` skill says.

## The page's address

The address is `$ADIFF_WEB_URL`, and `http://localhost:4317` when that is not set. Read it once and
use it everywhere below:

```bash
PAGE="${ADIFF_WEB_URL:-http://localhost:4317}"
```

## Start the page

Check whether it already runs, and never start a second one:

```bash
curl -s -o /dev/null -w '%{http_code}\n' "$PAGE/"     # 200 when it is up
```

adiff starts it:

```bash
adiff web              # prints http://localhost:4317 and keeps running
PORT=5000 adiff web    # another port
```

Ask the user to start it in a terminal of their own. A page started inside your session passes your
session's environment to the headless agents it starts, and stops when your session does.

`adiff web` answers `PageNotShipped` on an adiff installed with Homebrew or from a release binary,
which carry no page. The npm install does: `npm i -g @eliya-oss/agent-diff@alpha`.

The page asks the adiff that started it. `ADIFF_BIN` names another one.

## Hand a review over

Give the user this link, with the worktree's absolute path:

```bash
echo "$PAGE/review?worktree=$(pwd)"
```

Add `&base=<ref>` to pick the base the diff is read against. Then listen for comments as the `adiff`
skill says: one plain `adiff comment take --worktree .`, then
`adiff comment take --worktree . --wait 6900` in the background.

A link may only name a repository under `REVIEW_REPO_ROOTS`, a colon-separated list that defaults to
the user's home directory. The page refuses any other path and names the list.

## When the page does not work

- **Nothing answers at the address.** The page is not running, or it runs on another port. Ask the
  user which address they open, and set `ADIFF_WEB_URL` to it.
- **`adiff web` answers `PageStopped`.** Its `said` field is the page's last line. A port already
  in use is the usual cause: start it with another `PORT`.
- **Every review says the adiff it found is too old.** The message names the path and the version
  it needs. Run `adiff upgrade`, or point `ADIFF_BIN` at a newer adiff. The page reads the version
  again within 30 seconds, with no restart.
- **"This review cannot open".** The line under it says why: the path is outside
  `REVIEW_REPO_ROOTS`, the worktree does not exist, or the branch is not checked out anywhere.
- **The page is slow on a large branch.** It loads each file's rows when the file is opened, so the
  first open of a file costs one read. If every action is slow, `adiff serve` is not starting and
  the page starts one adiff per question: run `adiff serve < /dev/null` and read what it prints.
- **A comment the user wrote never reaches you.** Check that you listen in the worktree the link
  names: `adiff comment list --worktree .` lists what is filed there.

## Who is listening, and the headless agent

The review's header says whether an agent is listening. An agent counts as listening for 5 seconds
after it looks for comments, and `comment take --wait` looks twice a second, so one waiting agent
keeps the header on "listening". While a comment taken in the last 30 minutes has no answer, the
header says **An agent is working on N comments**.

When nobody is listening, the header offers **Start a headless <agent>** for the agent the user
chose, and the menu beside it offers:

- **Start a headless …** for every other agent installed.
- **Copy a prompt for your agent**: a prompt to paste into an agent session that is already open.
  It tells that agent to listen with `adiff comment take` and answer by id.
- **Copy a terminal command for …**: a command that opens the chosen agent in a terminal, already
  listening.
- **Agent settings…**: choose the agent and edit its commands.

A headless run starts the agent's command in the review's worktree, in the user's interactive shell
(with no input, and with oh-my-zsh's update prompt turned off, so the shell never waits on a question),
with a prompt to take comments, act on each, answer each by id, and stop after three empty waits
with nothing owed. The header shows its last line, **Log** opens its last lines, and **Stop** ends
it. The page never starts one by itself, and refuses a second while one runs or an agent listens.

The page knows Claude Code, Codex, OpenCode, Cursor Agent, Gemini CLI and Amp, and offers the ones
it finds on the user's `PATH`. The default headless commands, with the prompt added last:

| Agent        | Headless command                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| Claude Code  | `claude -p --allowedTools 'Bash(adiff:*)' --permission-mode acceptEdits --output-format stream-json --verbose` |
| Codex        | `codex exec --json --sandbox workspace-write --add-dir ~/.adiff --skip-git-repo-check`                         |
| OpenCode     | `opencode run --format json`                                                                                   |
| Cursor Agent | `cursor-agent -p --force --output-format stream-json`                                                          |
| Gemini CLI   | `gemini --yolo --output-format stream-json -p`                                                                 |
| Amp          | `amp --dangerously-allow-all --stream-json -x`                                                                 |

Codex needs `--add-dir ~/.adiff` because adiff writes there and the sandbox lets it write only in
the worktree. A command the user edits must still take the prompt as its last argument, so it
cannot end in a flag that takes several values.

Two variables move the page's own files:

- `ADIFF_WEB_CONFIG`: the settings file, `~/.config/adiff-web/config.json` by default. It holds
  the chosen agent and any command the user changed.
- `ADIFF_WEB_RUNS`: where each headless run's record and log go, `~/.adiff/web/runs` by default.
