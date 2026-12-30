Every adiff command answers in one line of JSON on stdout, takes the same options for saying which
branch it means, and reports a failure in the same shape. This page is that contract, and the loop an
agent runs against it. `adiff describe` prints the commands themselves, so nothing here lists them.

## What a command answers

A command that succeeds prints one line on stdout:

    adiff comment answer --worktree . --id c1 --body "Folded them into one InviteRejected."
    {"ok":true,"answered":1}

`ok` is always there, and the rest of the envelope is one key naming what the command is about:
`branches`, `comments`, `remarks`, `drafts`, `layers`, `reviewed`, `preferences`, and so on. `describe`
names that key for each command, so a caller knows where the payload sits before it runs anything.

`adiff review open` is the one command that answers in no JSON, because it opens the terminal.
`adiff upgrade` answers a person in plain text, and takes `--json` when a caller wants the envelope
instead. It is the only command that needs the flag.

## Address a branch

Every command that acts on a review takes either `--worktree <path>`, or `--repo <path>` with
`--branch <name>`. So the same command runs from your checkout and from the agent's worktree, and
standing anywhere inside the branch's worktree you can leave both out.

`--branch` takes the name `branch list` reports. `--base <ref>` diffs the branch against that ref for
this one command, and `auto` asks for the stacked parent explicitly.

## Failures and exit codes

A failure goes to stderr, never stdout, so stdout is always safe to parse:

    {"ok":false,"error":{"type":"UnknownBranch","retriable":false,
     "suggestion":"Run `adiff branch list` for the branches that have something to review."}}

The exit code says what kind of problem it is: `2` the request was malformed, `3` the branch, file,
comment or remark does not exist, `1` something unexpected. Read `suggestion` first, because it names
the command that resolves the failure, and retry only when `retriable` is true.

## Trim an answer with `--fields`

`--fields` keeps only the fields named, comma separated, so an answer stays small:

    adiff branch list --repo . --fields branch,files
    adiff layers show --worktree . --fields covered,partial,total,uncovered

An unknown field name is refused, and the failure names the fields the answer does carry.

## What `describe` prints

    adiff describe
    adiff describe --command 'comment send'

`describe` prints the catalog the commands themselves run on: every command with its options, which are
required, which take a value, which part of the loop it belongs to, whether it reads or writes, where
its payload sits, and an example. `adiff <command> --help` says the same for one command in plain text.
Both read the catalog the build is running, so neither goes out of date.

A misspelled command is refused with the nearest name adiff knows, and a noun with no verb after it is
refused with the verbs that noun has.

## From the command line

Two commands do from a shell what the terminal does with keys.

    adiff comment send --repo . --branch add-invitations \
      --file src/api/invitations.ts --start 12 --end 13 \
      --body "Three status checks in a row. One error shape would do."

`comment send` files one comment against a line range and hands it straight to the agent, exactly as
`ctrl+s` does. `--side` says which version the lines are on, `new` for the working tree and `old` for the
version being replaced, and defaults to `new`. `comment reply` continues a comment already sent, naming
it with `--to`.

    adiff comment list --repo . --branch add-invitations
    {"ok":true,"comments":[{"id":"1c43cb55","state":"answered","stale":false,
     "answers":[{"body":"Folded them into one InviteRejected.","asks":false}]}]}

`comment list` reports every comment on a review. `state` is where the thread stands, `stale` says the
branch has moved past the commit the comment was read at, and `answers` carries what the agent said, with `asks` true on an
answer that is a question back to you. `comment resolve`, `comment remove` and `comment restore` settle,
withdraw and reinstate one by id.

## The loop an agent runs

Four commands are the whole loop for the agent working in the branch. The skill installed by
`npx skills add Newbie012/agent-diff --skill adiff -g` teaches it these, so an agent that has the skill
needs nothing from this page. Read on if you are wiring an agent in yourself.

    adiff comment take --worktree .
    adiff comment take --worktree . --wait 6900
    adiff comment answer --worktree . --id <id> --body "what you did about it"
    adiff review pane --repo <repo> --branch <branch>

`comment take` collects the comments this branch is still owed an answer on. The first take of a session
collects all of them; after that, the agent listens with `--wait`:

    {"ok":true,"comments":[{"id":"1c43cb55","file":"src/api/invitations.ts","side":"new",
     "start":12,"end":13,"head":"63c11ce3",
     "snippet":"  if (res.status === 409) throw new AlreadyInvited(email)\n  ...",
     "body":"Three status checks in a row. One error shape would do."}]}

`snippet` is the exact text the reviewer had selected. `side` says whether the line numbers are on the
new file (`new`) or the version being replaced (`old`). `head` is the commit the diff was read at, so an
agent that has moved past it can say so rather than guessing at code that has already gone.

A reply the reviewer writes arrives through the same take, with an `id` of its own to answer against,
`replyTo` naming the comment it continues, and `thread` carrying what was said before it, oldest first.
A reply is short because it is the rest of a sentence, so read the thread before answering.

`comment answer` says what was done, against the id the take reported. `--question` marks the thread as
waiting on the reviewer instead, for a decision the work stops without; it is not for checking in.
Settling is the reviewer's, and the agent that wrote the answer cannot close the thread.
`--choice`, given 2 to 4 times, offers the reviewer answers to pick from, and `comment list` carries them
on that turn as `choices`. Picking one is an ordinary reply.

`comment doing` records one line of what the agent is doing on a comment it took, such as `Editing
driver.ts`. `comment list` reports the latest line as `doing`, with `body` and `at`, until an answer, a
settle or a remove clears it.

## The take rule and `--wait`

`--wait` blocks until a comment arrives or that many seconds elapse, and takes a whole number from 1 to
86400. Anything else is refused on stderr with exit `2`, because an instant empty answer reads exactly
like a wait that expired. An empty `comments` array means the wait ran out with nothing new, which is
not a failure.

A wait hands over only comments this review has not handed over before. A reply to an answer is a new
comment, and so is a comment the reviewer settled and then reopened. An agent working on one comment is
therefore never woken by that same comment. A take with no `--wait` collects every comment still owed
an answer. `--new` is no longer needed: beside `--wait` it is accepted and changes nothing, and on
a take with no `--wait` it is refused with exit `2`.

The skill has the agent run `--wait 6900` in the background and arm it again after each comment,
so a comment reaches it as an event rather than when somebody thinks to ask. 6900 seconds keeps the wait
under a two-hour limit on background commands, so it ends with an empty answer instead of being killed.

One wait listens per branch. Starting a second wait ends the first, which exits `0` with an empty
`comments` array and `"replaced": true`. The agent that owned the replaced wait leaves it ended, because
the newer wait is the one listening. A take with no `--wait` leaves the listening wait running.

A comment comes back on every take with no `--wait` until it is retired, and three things retire it: the
agent answers it, the reviewer settles it, or the reviewer removes it. So a plain take that runs twice hands
the same comment twice, and a crash or a second reader loses nothing.

## Open a pane with `review pane`

`review pane` opens the review beside the conversation, in tmux, Zellij, WezTerm or kitty, or as a
child terminal in Harbor:

    {"ok":true,"opened":true,"pane":"tmux","command":"adiff review open --repo /work/api"}

Anywhere else it answers `opened:false` and carries the command either way, so the agent quotes one line
rather than a paragraph. Open a pane when a review was asked for.

## Where the skill has to live

`-g` puts the skill in the home directory. Written into the repository instead, the skill is an untracked
file, and an agent working in a worktree of that repository does not see an untracked file in the
checkout beside it. So the skill reaches that agent only once it is committed.

When an agent cannot see the skill, run the install again with `-g`. `npx skills update adiff` brings an
installed skill up to the adiff running beside it; a skill one version behind gets a refused command with
a `suggestion` naming the fix.

## As an MCP server

    claude mcp add adiff -- adiff mcp

`adiff mcp` serves the agent's side of a review over MCP. Each command `describe` marks
`"agent": true` is a tool named for it, such as `comment_take` and `layers_set`. A tool takes the
command's options as fields and answers with the command's JSON as structured content. No tool waits.
The server also serves the skill that shipped with it, which Claude Code lists as `/adiff:review`.

    claude mcp add adiff -- adiff mcp --push
    claude --dangerously-load-development-channels server:adiff

With `--push` the server listens for the worktree in place of a `comment take --wait`, and hands each
new comment to the session as a channel event. One of the two listens at a time: a wait that is running
keeps listening, and a wait started later takes over from the server. Claude Code drops the event when
the session was started without the channel, so use `--push` only with the second command.

## Drafts on a pull request

When you are reading somebody else's pull request rather than an agent's branch, a note to the author is
a draft of what you will say on that pull request. Nothing reaches GitHub until you send it.
[Comments](Comments) covers the keys; these are the commands underneath.

    adiff draft list --repo . --branch their-change
    adiff draft add  --repo . --branch their-change --file src/api.ts --start 40 --end 52 --body "…"
    adiff draft edit --repo . --branch their-change --id d1 --body "…"
    adiff draft drop --repo . --branch their-change --id d1
    adiff draft send --repo . --branch their-change

The review page uses `comment send --theirs` for a private question about somebody else's pull
request and `draft add --reviewer` for a note you write to the author. An agent leaves off
`--reviewer` so you can read its draft before sending.

`draft add` anchors the same way `comment send` does, and `--id` for `edit` and `drop` is the one `list`
reports. `draft list` also says whether each draft is `unread`, meaning the agent wrote or rewrote it
and you have not opened it in the review. `draft send` posts every held comment to the pull request as
one review, under your name, and only you run it. An agent helping you draft writes the wording and
lists the drafts back; it never sends. A comment you write to the agent from such a branch carries
`theirs`, and one that asks for a rewrite carries the `draft` id, so `comment take` tells the agent
which is which. Where GitHub confirms some of the comments and says
nothing about the rest, adiff reports `PartlySent`: what it confirmed is on the pull request, what it did
not is still held, and running the same send again sends only those.

## Read next

- [Threads](Threads), the reviewer's side of an answer.
- [Layers](Layers), the reading order an agent publishes when the reviewer asks for one.
- [When something goes wrong](When-something-goes-wrong).
