# PRD-007 — Command surface

> Every behavior adiff has, reachable as a command that answers in one line of JSON.

- **`resume` opens the review that was left last.** Coming back to a repository meant opening the
  terminal, reading a list of branches, and finding the one that was being read an hour ago — a list
  that is longest exactly when the reviewer has the most work in flight. Opening a branch stamps that
  branch with the moment, and `resume` opens the branch whose stamp is newest, taking the repository
  from where it is run. `resume --check` names that branch without opening anything, so a caller can
  ask, and a repository nothing has been opened in says so and names `review open`.

- **Status:** `accepted`
- **Owner:** TBD
- **Last updated:** 2026-11-29

## Problem Statement

A behavior that exists only inside a UI cannot be scripted, cannot be checked in CI, and cannot be
tested without driving a terminal. It also cannot be used by the agent, which has no screen. A
review tool whose review actions are trapped in its interface is half a tool.

## Solution

Every behavior is a subcommand. The terminal is one caller of those commands and has no private
path to anything. Each command answers with a single line of JSON and an exit code, so a shell, a
test, and an agent all consume adiff the same way.

Failures answer in the same shape as successes, with a tag naming what went wrong and the context
needed to fix it.

## User Stories

1. As a `reviewer`, I want to comment from a script, so that a repetitive review is automatable.
2. As an `agent`, I want machine-readable answers, so that I can consume adiff without parsing
   prose.
3. As an `operator`, I want a non-zero exit on failure, so that adiff composes with `&&` and CI.
4. As a `caller`, I want a failure to tell me what was wrong and what would have been right, so
   that I can correct it without reading the source.

## Implementation Decisions

### Owns

Subcommand names, option parsing, the response envelope, exit codes, and the error vocabulary.

### Does not own

The behavior behind each subcommand (PRDs 001–006); the runtime flags needed to start
([PRD 009](009-runtime-and-configuration.md)).

### Public contract

Commands are noun-verb, so the nouns group and a new verb does not need a new top-level word:

A review is addressed by `<review>`, which is either `--worktree <path>` or the pair
`--repo <path> --branch <name>`. Both name the same thing, so every command that acts on a review
takes either. With neither, the review is the worktree the command is run in.

| Command | Options | Answers |
| --- | --- | --- |
| `branch list` | `--repo` | `{ok, branches: [...]}` |
| `comment send` | `<review> --file --start --end --body [--side] [--base] [--id] [--at]` | `{ok, batch}` |
| `comment take` | `<review> [--wait <seconds>]` | `{ok, comments: [...], branch}`, and `replaced: true` on a wait a newer wait ended |
| `comment answer` | `<review> --id --body [--question] [--choice …]` | `{ok, answered}` |
| `comment doing` | `<review> --id [--body]` | `{ok, doing}` |
| `comment list` | `<review>` | `{ok, comments: [...]}` |
| `comment resolve` | `<review> --id` | `{ok, settled}` |
| `comment remove` | `<review> --id` | `{ok, removed}` |
| `comment restore` | `<review> --id` | `{ok, restored}` |
| `file review` | `<review> --file` | `{ok, reviewed, total}` |
| `review progress` | `<review>` | `{ok, reviewed, changed, total}` |
| `layers set` | `<review> --file <file\|->` | `{ok, layers}` |
| `layers show` | `<review>` | `{ok, layers}` |
| `review open` | `--repo` | opens the terminal |
| `review pane` | `--repo` | `{ok, opened, pane, command}` |
| `install t3` | | `{ok, t3: {file, changed}}` |
| `t3 review` | `[--listen]` | a link to the current worktree on the review page |
| `t3 send` | | `{ok, t3: {sent, unanswered}}` |
| `upgrade` | `[--check] [--json]` | plain text, or `{ok, upgrade}` |
| `web` | `[--json]` | the page's address, or `{ok, page}` ([PRD 016](016-the-page.md)) |
| `theme list` | | `{ok, themes}` with each preset’s ID, name, light or dark appearance and source |
| `theme show` | | `{ok, theme}` with current overrides, defaults and ranges |
| `theme fonts` | | `{ok, fonts}` with font families available on the machine |
| `theme set` | `--name --value` | `{ok, theme}` after changing one field |
| `theme apply` | `--file <path\|-> [--if-missing]` | `{ok, theme}` after replacing the theme from JSON |
| `theme reset` | `[--name]` | `{ok, theme}` after restoring one field or the whole theme |
| `describe` | `[--command <name>]` | `{ok, commands: [...]}` |
| `mcp` | `[--worktree <path>] [--push]` | speaks MCP, [PRD 015](015-an-mcp-server.md) |

- **`adiff install t3` adds two actions to the worktree root's `t3.json`.** The short labels
  fit in the thread panel. **adiff** runs `t3 review --listen` in the thread’s worktree.
  **Retry adiff** sends a manual request. Reinstalling updates the original action names
  and the link-only command without duplicating either action. Existing settings and actions
  survive. A file adiff cannot read as a JSON object, a link, a conflicting action or more
  than 50 actions after installation stops the install without changing the file.
- **`adiff t3 review` prints a link the reviewer can open in T3 Code.** The path in the link is
  the worktree where the action runs, even when the action was installed elsewhere. The page
  starts on localhost if needed. Help describes the link as plain text. An existing page stays
  running. `ADIFF_WEB_URL` names an already running page instead.
  No action stores the path or a T3 thread id in the project.
- **`adiff t3 review --listen` keeps the review connected to its T3 Code thread.** It checks
  the thread before listening, prints the link once and listens even when the page was already
  running. A plain `t3 review` still prints the link without subscribing. A listener uses the
  same T3 CLI as `t3 send`. [PRD 004](004-comment-delivery.md) owns delivery.
- **`adiff t3 send` asks the current T3 thread to collect outstanding comments.** It uses
  `T3CODE_THREAD_ID` and the T3 CLI (`T3CODE_CLI_PATH`, then `~/.t3/bin/t3`, then `t3`).
  The action refuses a missing thread, a thread waiting for input or a different worktree
  or branch. An empty review sends no message. Unknown answer
  fields are refused before installing an action or sending a message. All three commands run outside `serve`.

- **The page and the agent use the same theme.** `theme show` names the choices in `theme.values`.
  `preset` sets the interface. `syntax` follows it by default (`auto`) or takes another ID from
  `theme list`. The defaults include the built-in themes and the selected palettes. A syntax
  colour’s `-italic` setting takes `on` or `off`. Resetting the setting restores the theme’s style.
  `code-weight` takes 100 to 900 in steps of 100. It starts at 400 and leaves line height alone.
  A colour name starts with its preset, as in `warm-background`. A file can contain those values
  alone or the full answer from `theme show`. A bad field or value refuses the whole change with
  `InvalidTheme`, exit 2. Concurrent single-field writes preserve each other. `--if-missing` only
  imports older browser choices when the store has never held a theme.
- **Success is `{"ok":true, …}` on stdout, exit 0.** One line, no indentation. The caller pays for
  every byte, so nothing is printed for a human's benefit.
- **Failure is `{"ok":false,"error":{…}}` on stderr, with a non-zero exit.** Nothing but the answer
  ever reaches stdout, so a caller can parse stdout unconditionally rather than sniffing it.
- **Exit codes distinguish what to do about it**, so a caller can branch without reading the body:

| Code | Meaning |
| --- | --- |
| `0` | Success |
| `1` | Unexpected failure. Retriable |
| `2` | Usage or validation error. The request was malformed |
| `3` | Not found. The branch, file, or command does not exist |

- **`adiff` on its own opens the review when a person is watching.** A reviewer typing the name of
  a tool means to use it, and making them remember `review open --repo .` to get there is a toll on
  the one command they type most. It opens on the repository they are standing in. When nothing is
  watching — output piped, or an agent calling it — it explains itself as before, because a command
  that blocks on a terminal nobody is looking at is worse than a command that says nothing.

- **Every error carries `type`, `retriable`, and `suggestion`.** The suggestion names the command
  that would resolve it, so a caller can recover without reading documentation.
- **`--fields a,b`** projects the answer down to the named fields, at every level. An agent listing
  twenty branches to pick one by name pays for names, not for every SHA and count.
- **`describe`** returns the catalog: each command's options, which are required, its safety
  classification, whether it is the `agent`'s to run, and the key its payload sits under. Nothing about the surface has to be learned
  from prose.
- **Errors are named for what happened**, and carry what the caller needs:

| Tag | Carries |
| --- | --- |
| `UnknownBranch` | The branch asked for, and the branches that exist |
| `UnknownFile` | The file asked for, and the files in the diff |
| `UnselectableRange` | The file and the range the diff does not show |
| `UnknownCommand` | The name that was given, and the nearest name or noun's verbs |
| `MissingOption` | The option that was required |
| `UnknownOption` | The option given, the command, the options it takes, and the nearest one |
| `RemovedOption` | The option a command no longer takes, the command, and the reason |
| `UnexpectedArgument` | The bare word given, and the command that takes none |
| `SeveralIds` | The ids given to a command that takes one |
| `IdGivenTwice` | The bare id and the `--id` it was given beside |
| `AmbiguousId` | The start of an id, and the ids it fits |

- **`--side` defaults to `new`.** Anything other than `old` reads as `new`.
- **`--id` and `--at` default to a fresh UUID and the current time.** They exist so a caller can
  make a submission reproducible.
- **Exactly one place runs an Effect**, at the process edge. Nothing below it decides how the
  program exits.

- **`review pane` puts the review in front of the reviewer.** An agent that finishes work can open
  the terminal in a split pane beside the conversation, so the handover ends in a review rather than
  an instruction. It splits through whichever multiplexer is running, read from the environment:
  `TMUX`, `ZELLIJ`, `WEZTERM_PANE`, `KITTY_LISTEN_ON`, or Harbor (`HARBOR_SOCKET` with
  `HARBOR_PANE_ID`), where the review opens as a child terminal under the agent's.
- **A terminal that cannot split is not a failure.** The answer carries `opened: false` and the
  command to run, so a caller has the fallback in the same reply and needs no second code path.
  Ghostty, Terminal.app and a bare tty all land here.
- **The pane runs the binary that launched it.** A caller reaches `review pane` through whatever
  path invoked adiff, and that path may not be on `PATH`, so the split runs the same executable
  rather than the word `adiff`. The `command` field stays friendly, because a human reads it.
  Harbor is the exception: it runs only allowlisted programs, matched by name, so its child is
  asked for `adiff` itself.
- **Asking is the caller's job.** The command splits when it is run. Nothing in the surface can
  tell whether the reviewer wanted a pane, so the skill carries the rule: open one when a review was
  asked for, never because work finished.

- **First contact teaches the loop, not the catalog.** A caller that has read nothing runs `adiff`
  and needs to know what it is supposed to do here, which is a sequence rather than a list: collect
  the comments, act on them, answer them, publish the reading order. The catalog answers a different
  question, so bare `adiff` carries the sequence and points at `describe --command <name>` for one
  command's options, which costs a caller a tenth of the whole catalog.
- **An empty answer carries a hint.** `comment take` on a worktree with nothing waiting is where a
  confused caller lands, so that answer names the two things it does not yet know: `--wait` blocks
  until a new comment arrives, and `comment answer` sends a reply back. The field appears only when the
  array is empty, so a caller with comments pays nothing for it. A [wait](CONTEXT.md#wait) that was
  replaced carries a different hint, which tells the caller to leave that wait ended
  ([PRD 004](004-comment-delivery.md)).
- **`upgrade` upgrades.** It is an imperative, and a person who types it has already decided. So it
  works out how this copy was installed and runs the command that replaces it, for the routes it
  can run: Homebrew, npm and bun. Handing back the command they meant to run, and mentioning that a
  second flag would have run it, is a worse answer than doing the thing.
- **A successful install restarts each running `adiff web` server for this installation and store.**
  The upgrade waits for the page to answer again at the same address. If the restart fails,
  the upgrade reports that the install succeeded and names the port that needs attention.
  An upgrade never starts a stopped page. A check, a current build and a failed install leave
  the running page alone.
- **`--check` asks instead of telling.** It reports the same finding, names the command, and runs
  nothing. `upgrade` reads as an instruction and `upgrade --check` reads as a question, which is the
  distinction the two behaviors actually have.
- **`--run` is still accepted, and does nothing.** It named the behavior that is now the default, so
  a script or a skill that still passes it keeps working. It is not in the catalog, because
  `describe` must not offer a flag for what already happens.
- **`upgrade` answers a person, because a person is who runs it.** Every other verb exists to be
  called; `upgrade` exists to be typed, and its answer is about the installation rather than about
  the repository. So it prints prose on stdout, and `--json` gives the envelope for a caller that
  wants `route`, `current`, `latest` or `ran` as data. `upgrade` is the only command that takes
  `--json`, because it is the only one whose answer is prose without it.
  `--json` changes the shape of the answer and nothing else: `upgrade --json` upgrades, and a caller
  that only wants to know pairs it with `--check`.
- **An upgrade that can be done says two things: the command, and the version it landed on.**
  Nothing else. A person who typed `upgrade` has decided, so telling them which package manager
  installed the build, which registry tag matters and what adiff is about to do is a wall of prose
  standing between them and the one fact they came for. The command is on its own line, prefixed
  `$`, because they asked what was run; the installer's own output is left alone rather than
  swallowed, so a slow install visibly lives; and the last line names the version. Under that sits
  one line naming `npx skills update adiff adiff-web`, because the skills are half of what was
  installed and adiff cannot update them: the skills CLI owns where it went. `--json` runs it silently, because a
  caller parses stdout.
- **Explanation is what a refusal is for.** A route adiff cannot run has to say why, because
  otherwise doing nothing reads as a failure. A route it can run does not, because the outcome
  speaks. So the one-clause reason lives on the paths that need it and nowhere else.
- **The already-current answer is one line, and runs nothing.** There is nothing to do, so there is
  nothing to say beyond which build is installed.
- **A registry that never answered is worth a line even mid-upgrade**, because the version cannot be
  named afterwards and a person who is told neither the old nor the new number has learned nothing.
- **What happened comes before what to do next.** After a successful upgrade adiff names the version
  now installed, which is what a person who just upgraded wants to know, and only under that the one
  thing they still have to do themselves. When the registry never answered, adiff does not know that
  version and says so instead of guessing.
- **Upgrading names the command that updates the skill.** A build and the skill that documents it
  are one thing, so leaving last month's skill beside this month's binary hands an agent
  instructions for a tool that has moved. adiff used to rewrite the skill itself, which only ever
  worked for a Claude Code install that had been copied rather than linked; `npx skills update
  adiff` works for every agent and every install, so the line says that and adiff writes nothing.
- **A route adiff cannot perform explains rather than pretends.** A downloaded binary cannot rewrite
  itself while it is running, and a checkout is not adiff's to pull. Both print why, and the command
  that does it. Doing nothing is the right outcome; sounding like it upgraded is not.
- **An upgrade that was asked for and did not happen exits `1`.** A refusal, a failure, and a
  registry that never answered on a route adiff cannot run all leave the person on the version they
  started on, and `adiff upgrade && …` should see that. Already current exits `0`, because nothing
  needed doing, and `--check` always exits `0`, because a report that was produced is a success.
- **The envelope keeps the surface contract, whatever the exit code says.** `--json` answers
  `{"ok":true, …}` and exits `0` even when nothing was upgraded, carrying `ran: false` the way
  `review pane` carries `opened: false`. The exit code is for the shell a person typed into; a
  caller branches on the field it already parses. If the install succeeded but the page could
  not restart, `ran` stays true and `restartFailed` lists the affected port numbers.
- **A suggestion names the command the caller ran.** An error raised by several commands cannot
  name one of them, so its suggestion describes the correction instead. `UnknownWorktree` reaches
  `layers set`, `layers show`, `comment answer` and `comment resolve`, so it explains what a
  worktree path has to be rather than naming a verb the caller did not use.

- **Prose is printed when, and only when, help was asked for.** `adiff` with no arguments,
  `--help`, `-h`, `help <command>`, and `--help` anywhere after a command name print prose on
  stdout and exit `0`. Every other invocation answers in the envelope, whoever is watching. The
  surface never inspects whether a terminal is attached, because output that changes shape under a
  pipe cannot be tested and breaks a caller that redirects.
- **`--help` works at every level.** `adiff <command> --help` prints that command's own page: what
  it does, a usage line with every option and which are required, the shared `--fields`, its
  example, and the key its answer sits under. `adiff <noun> --help` lists that noun's verbs. The
  flag is accepted in any position, so it works on a command line the caller was already typing.
- **The top-level list is grouped by the part of the loop each command belongs to**, not
  alphabetically and not by noun. A person reading it is looking for the next thing to do, and a
  flat list of twenty-one verbs does not answer that.
- **Every command carries a `group` in the catalog.** An agent handed a flat list has to infer a
  sequence from it, which a list cannot carry. The group names the phase, so `describe` conveys the
  same shape the human help does at a cost of one short string per command.
- **An unknown command names the nearest thing it knows.** The envelope keeps `known` for callers
  that enumerate, and adds `didYouMean` when the name given is one small edit from a real one. When
  the name is a noun that exists, the envelope carries that noun's `verbs` instead. In both cases
  the suggestion names the `--help` that would have answered, rather than pointing at `describe`.
- **A missing option names the command that wanted it.** `MissingOption` carries `command` and its
  `usage` line, and suggests `adiff <command> --help`. The tag alone said which option was missing
  but not what the caller should have typed.
- **`comment take` reports the branch it collected for**, so an agent that has just taken comments
  can name the review it is working on without shelling out to git.
- **One review, two spellings.** A review is a worktree, which is checked out on a branch. A
  reviewer at the main checkout knows the branch and not the worktree path; an agent knows the
  worktree it is standing in and not the repository root. Both were true before, and the surface
  answered it by splitting into two vocabularies that never met: eleven commands took
  `--repo --branch`, four took `--worktree`, and an agent that took comments could not then list
  them. Every command that acts on a review now accepts either form and resolves the other itself.
  Neither is the primary; they are two ways to write the same identity.
- **There is one way to send a comment.** `comment send` sends one comment against a line range,
  and it goes at once. The surface used to carry a second way — stage several, then send them as
  one review — which meant two verbs, two shapes of answer and two states a comment could be in,
  to save an agent one wake-up it never noticed.
- **Taking a comment out is one verb.** `comment remove` withdraws a comment that has been sent,
  and what is kept of it is adiff's problem rather than the caller's.
- **`comment list` reports comments, and an answer is a field on one.** A comment carries its
  answers, whether it is settled, and whether it has gone stale. There is no separate thread noun
  in the surface, because a thread is what a comment looks like once someone has replied.
- **`--choice` is the one option that may be given more than once.** Each one is a choice offered
  on a question, in the order given. Every other option keeps the last value it was given.
- **`file review` is the CLI spelling of what the terminal calls marking a file reviewed.** The
  terminal says "Mark reviewed" and counts "3/7 reviewed", so the command says `review` and answers
  with `reviewed`.
- **An unknown command does not print the catalog.** The refusal carries `didYouMean` when the name
  is a near miss, or the noun's `verbs` when the noun exists, and otherwise nothing but the
  suggestion. Listing every command in every refusal buries the useful part, and `describe` already
  exists for a caller that wants the whole surface.

- **A review left unnamed is the worktree the command is run in.** An agent works inside the
  worktree under review, so the current folder is the answer it expects. A command that acts on a
  review and is given neither `--worktree` nor `--repo` with `--branch` uses the worktree that holds
  the current folder, from any folder inside it. `--branch` alone names a branch of the repository
  the command is run in. Outside a git worktree the command is refused with `MissingOption`, as
  before.
- **A comment id can be given bare.** `comment doing c1` means `comment doing --id c1`, on every
  command whose options include `--id`. A bare id beside `--id` is refused with `IdGivenTwice`,
  because adiff cannot tell which one was meant. Two bare ids are refused with `SeveralIds`, and the
  suggestion says to run the command once for each. A bare word on a command with no `--id` is
  refused with `UnexpectedArgument`, because a word adiff dropped in silence looks like a word it
  used.
- **The start of an id names it when no other id starts the same way.** A caller that kept the
  first eight characters of an id can pass those. An id given in full always names itself. A start
  that fits several ids is refused with `AmbiguousId`, which lists the ids it fits. This holds for
  comment ids, draft ids and remark ids, on `--id` and on `comment reply --to`.
- **`comment doing` needs no `--body`.** Without one the line reads `Working on it`, so the
  shortest call an agent can make still tells the reviewer the comment was picked up.
- **`--json` is refused where it does nothing.** Every command but `upgrade` answers in JSON
  already, and an option accepted in silence teaches a caller that it worked. The refusal is
  `RemovedOption`, and its `reason` says the answer is JSON without it.
- **`layers set` reads its document from `--file`.** The option names a file, or `-` for stdin.
  `layers set --json` still works as another name for `--file`, because skills update separately
  from the binary and an agent following an older installed skill must still be able to write its
  layers; given beside `--file`, it is dropped. Retired and renamed options come from the one table
  in the catalog.
- **`--fields ok` is accepted.** `ok` is in every answer, so naming it is never a mistake. Named
  alone it narrows the answer to `{"ok":true}`, which is what a caller that only wants to know the
  command worked is asking for.
- **An unknown option names the nearest one the command takes.** `UnknownOption` carries the
  `command`, its `usage` line, the options that command takes as `known`, and `didYouMean` when the
  option given is a near miss or a common other name for one: `--comment` for `--id`, `--message`
  for `--body`.
- **An unknown verb names the verb that does the same thing.** `layers get` is one letter from
  `layers set`, and the caller meant `layers show`. So `get`, `view`, `ls`, `delete` and `rm` name
  the verb with their meaning before spelling is compared, and the refusal carries the noun's
  `verbs` beside `didYouMean`.
- **Every command says who it is for.** The catalog carries `audience` on each command: `reviewer`
  for a command that speaks for the person reviewing (opening the terminal, writing or settling a
  comment, sending a review, changing a preference), `agent` for a command that speaks for the
  agent in the worktree (taking a comment, answering it, writing layers), and `anyone` for the rest,
  which only read or hold work for the reviewer to send. `describe` answers it, a command's help
  page names it, and the top-level help marks the reviewer's commands. A caller that exposes adiff
  to an agent as tools reads this field to leave the reviewer's commands out.

### Deferred decisions

| Decision | Trigger |
| --- | --- |
| A `--json`/`--human` split on the rest of the surface | Someone reading raw envelopes for a command an agent also calls. It landed on `upgrade` alone, where the reader is always a person |
| Submitting several comments in one command | A reviewer batching a review offline |
| `--format ndjson` for streaming large answers | A branch whose answer is too large to buffer |
| `--cursor`/`--limit` pagination | The same |

## Testing Decisions

Observed by spawning the real binary as a subprocess and reading its envelope and exit code —
never by calling the command functions in-process. This is not ceremony: an in-process test cannot
see a program that fails to start, and the class of bug that only appears under a real Node
process has already shipped once here.

Behaviors that must be covered:

- Each subcommand answers with its documented envelope and exit code.
- Each error tag is produced by the situation it names, with its context populated.
- An unknown subcommand is refused, and the refusal names the commands that exist.
- A failure leaves stdout empty.
- `--fields` returns the named fields and nothing else.
- `describe` lists every command with its options and required flags.
- `upgrade` on a runnable route runs the install command and ends by naming the version installed.
- `upgrade` on a route adiff cannot run explains why, runs nothing, and exits `1`.
- `upgrade --check` on the same install prints the command and runs nothing.
- `upgrade` on a current install prints one line and runs nothing.
- `upgrade --run` behaves exactly as `upgrade` does.
- `review pane` in Harbor opens the review as a child terminal running `adiff review open`.
- `comment answer --choice` given once, or five times, is refused.
- A command run inside a worktree with no review named acts on that worktree.
- A bare id, the start of an id, and `comment doing` with no `--body` each do what the full form does.
- `--json` on a command that already answers in JSON is refused, and `layers set --json` reads the document as `--file` would.
- `describe` and help say who each command is for.

## Out of Scope

- Shell completion.
- Configuration files. Options are explicit, and the environment only says where the store and the
  registry are.
- Any output format other than the JSON envelope.

## Further Notes

`review open` is the one command that does not answer in JSON, because it hands the terminal to
the reviewer instead. It is the exception the rule is built around: the terminal is a caller of the
surface, not a hole in it.

The audience for this surface is an agent as much as a person, and an agent pays for every token it
reads. That is why the answer is compact by default, why `--fields` exists, why failures stay off
stdout, and why `describe` exists at all — an agent that can ask what the commands are does not
need a documentation page in its context.
