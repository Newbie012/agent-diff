# Context — adiff glossary

The vocabulary every PRD reuses. Add a term here when a PRD introduces one; never invent a synonym
in a PRD for something already named below.

adiff keeps this list short deliberately. A review tool accumulates near-synonyms fast — lane,
chapter, walkthrough, tray — and each one costs the reader a translation.

Entries are ordered alphabetically within each section.

---

## People

### Reviewer

The engineer reading the diff. One person, running several agents in parallel worktrees of one
repo. Everything adiff shows is for them; everything adiff sends is from them.

### Agent

The coding agent still sitting in the worktree being reviewed. It receives comments and answers
them with work, not with prose. It is a consumer of adiff, never a user of the terminal.

### Operator

Whoever configures adiff: the runtime, the store root, where the skill is installed. In practice
the same person as the reviewer, but the concerns are separate.

---

## Review

### Anchor

What a [comment](#comment) is attached to: [file path](#patch) + [side](#side) + line range +
[blob](#blob) + the exact snippet that was selected + the version of the file it was written on. An
anchor carries enough for the agent to act without opening the file, and enough to tell later that
the code moved.

### Outdated

A [thread](#thread) whose commented lines were changed or deleted after it was written. It is placed
where that change sits now and keeps the snippet it was written on, the same word the forge uses for
a [remark](#remark).

### Moved past

A [thread](#thread) whose code is no longer in the diff, or was changed rather than only reworded.
The review panel lists it under "The branch moved past these" and no line draws it, in the terminal and in any second
client, because adiff answers `movedPast` and both draw from that. No file or layer part counts it among its open
threads, so neither carries a mark for a thread the reader could not find there.

### Part

The lines of one file that one layer's spans hold. A file three layers share has three parts, each
with its own line counts, comments and read mark.

### Stand

The mark a [thread](#thread) carries: ○ filed, ◎ waiting on the agent, ● answered, ◉ asked, ✓
settled. A file or a layer shows the loudest stand among its open threads. A line shows the loudest
among all of its threads, so a line whose threads are all settled shows ✓.

### Branch

A git worktree and the ticket branch checked out in it. The unit of review. adiff never says
"worktree" in user-facing text; the reviewer thinks in branches.

### Comment

An anchored note written by the reviewer, belonging to one [branch](#branch).

### Draft

A note to the author of somebody else's pull request, held on the reviewer's machine until every
draft on the [branch](#branch) is sent as one review. It has no id an [agent](#agent) answers. The
agent may write or rewrite one; only the reviewer sends. The text being typed in the compose box is
not a draft, it is the text.

### Remark

An anchored remark on the [branch](#branch)'s pull request, read from the forge rather than written
in adiff. It carries the handle that left it, which may be the reviewer's own, and every reply in
its thread. The reviewer triages it; it reaches the agent only as a [comment](#comment) the reviewer
accepted.

### Review

A set of comments submitted together as one hand-over to the agent.

### Settle

The reviewer's act of closing a [thread](#thread), because the point was addressed and needs nothing
more. Settling takes the thread out of the diff, leaving ✓ on its line, and retires the comment, so
the agent stops being handed it. Only the reviewer settles: an agent can answer, and can say its
answer asks something, but it cannot close the point it was answering. Removing a comment retires it the same way, and says the
reviewer should not have made it.

### Side

Which version of the file a line number refers to: `new` for the working tree, `old` for the
version being replaced. A comment's range on the new side never selects removed lines, and the
reverse. A layer's span on the new side holds the lines removed between its new lines too, and one
on the old side holds removed lines only ([PRD 006](006-narrative-review.md)).

### Since review

What changed in a file between the version the reviewer [vouched](#vouched) for and the worktree
now. Marking a file keeps the content of the version marked, so adiff can show this; a vouch
written before it did may have no content to compare against.

### Thread

One [comment](#comment) and everything said since: the agent's answers and the reviewer's replies,
oldest first. It is what the reviewer acts on rather than the comment underneath — one stop for the
cursor, [settled](#settle) or removed whole.

### Vouched

A file the reviewer marked as reviewed, recorded against the [blob](#blob) it was reviewed at. When
the agent rewrites the file the blob changes and the vouch lapses on its own — nothing has to
notice or invalidate it.

---

## Diff

### Blob

The git object SHA of a file's contents on the branch side of the diff. adiff uses it as the
staleness signal: same blob means the reviewer and the agent are looking at the same bytes.

### Block

A run of added lines, or of removed lines, in one [hunk](#hunk), that ends at a blank line or an
unchanged one. Each of its lines is known by its text and by the line above it on its own side, with
spaces ignored, never by its file or commit, and a block is read when every one of its lines is. In
a [stack](#stack), a file marked read records those lines, so the same text met again after a
rename, a move or a rebuilt stack is already read, however a later diff cuts it into blocks.

### Gap

A run of file lines a [patch](#patch) leaves out: above its first [hunk](#hunk), between two of
them, or below the last. A gap knows how many lines it holds back and can hand them back a chunk at
a time without touching any other gap.

### Hunk

A contiguous `@@` group within a [patch](#patch). The unit of coverage.

### Patch

One file's changes within a [branch](#branch): header lines, hunks, and rows.

### Row

One line of the rendered diff, counted from the start of the patch. The coordinate space the
terminal moves the cursor in. Rows and file line numbers are different things and are converted in
exactly one place — see [PRD 002](002-diff-and-anchoring.md).

### Reindent

A removed [row](#row) and an added row in one [hunk](#hunk) that carry the same text once their
leading whitespace is set aside. The line moved sideways, and nothing in it changed, so the diff
shows the pair as one unchanged row that stands on both sides. A block wrapped in a new function
then reads as two added lines, the opener and the closer, and not as a rewrite of every line inside.

---

## Terminal

### Overlay

A box the terminal draws over the review for one question — the command palette, the search, the
base picker, the thread reader, the settling prompt, the sheet of keys. Every overlay shares one
grammar ([PRD 003](003-review-terminal.md)): title, query, rows, keys.

### Sheet

An [overlay](#overlay) that spans the terminal instead of floating over its middle. The sheet of
keys fills the screen; the preferences sheet sits along the bottom edge and leaves the review
readable above it.

---

## Delivery

### Inbox

The append-only record of everything submitted for one [branch](#branch). The reviewer writes to
it, the agent reads from it, and neither has to be running for the other to work.

### Store

Where review state lives on disk: the [inbox](#inbox), the agent's answers, the
[vouches](#vouched), and which [threads](#thread) are settled, removed or read. Rooted at
`~/.adiff` by default, overridable with `ADIFF_ROOT`.

### Take

The agent's act of collecting every comment it still owes an answer. A comment comes back on every
take until it is retired: answered by the agent, or [settled](#settle) or removed by the reviewer.

### Wait

A [take](#take) that blocks until a comment arrives or its seconds run out, started with
`comment take --wait`. A wait collects only the owed comments no earlier take handed over. One wait
listens per worktree. Starting a second one makes it the listening
wait, and the first is **replaced**: it ends at once, hands over nothing, and answers with
`"replaced": true`.

### Tool

One command of the [agent](#agent)'s side of a review, offered by `adiff mcp` to an MCP client. It
takes the command's options as named fields and answers with the command's answer.

### Push

`adiff mcp --push` handing each comment new to a review to a Claude Code session as a channel
event. The server listens in place of a [wait](#wait), on the same claim, so one of the two
listens on a worktree at a time.

---

## Clients

### Page

The review in a browser: the program in `web/` that draws a branch's review from adiff's answers.
"The page" always means this one. It is a [second client](#second-client), and
[PRD 016](016-the-page.md) owns it.

### Second client

A program other than the terminal that reads and writes a review through adiff's commands. It draws
what adiff answers and works out no number, state or order itself.
[PRD 014](014-a-second-client.md) owns what adiff answers one.

### Serve

`adiff serve`: one long-lived adiff that answers a request per line on a pipe and reports when a
review it watches changes. A [second client](#second-client) that asks often keeps one running.

---

## Layers

### Layers

An agent-authored reading order over the same diff — a beginning, a middle, an end — instead of
alphabetical file order. Optional, versioned, and pinned to a commit, so a reader can tell when the
layers describes code that has since changed.

### Ticket

A layer that holds [sublayers](#sublayer). It has a title and a note, and its code lives in its
sublayers. One ticket is one piece of work too big to read as a single pull request, or, when it
carries a [range](#range), one pull request read in parts. It takes a whole number in the reading
order, like a plain layer: 2.

### Sublayer

A layer inside a [ticket](#ticket), sized to read like one pull request. It has a title, a note and
spans, as a plain layer has, and it holds no layers of its own. Under a ticket with a
[range](#range), a sublayer is one of that pull request's parts: it carries no range of its own, and
its spans slice the ticket's diff as a plain layer's slice the branch's, and the rows no part names
read in one last part titled `not in any layer`. It is numbered under its ticket:
2.1, 2.2. Where the screen counts sublayers it says "part" ("part 2 of 3", "1/3 parts"), which is
the screen's word only. In this glossary a [part](#part) is one file's lines in one layer.

### Range

The commits a layer explains, named by its `ref`, the commit it ends at, and its `parent`, the
commit it starts from. A layer with a range shows its own diff, `parent..ref`, instead of a slice of
the branch's diff. A [ticket](#ticket) may carry the range instead of its sublayers, which then read
slices of that one diff. `layers set` records each name with the commit it resolved to: `at` for the
`ref`, `from` for the `parent`.

### Stack

A layers document whose layers carry [ranges](#range), each starting where the one before it ends,
so a stack of pull requests reads as one review. A document is a stack or a slice of the branch's
diff, never both.

### Layer key

The name a ranged layer is known by across rewrites of its commits: its `ref` as written, which in a
[chain](#chain) is the branch. Read marks and comments belong to a ranged layer by its key, so they
hold when the commit under the name changes.

### Chain

A [stack](#stack) named as a base and the branches above it in order, which adiff works out again on
every read: layer N is what branch N adds over branch N−1. It never goes stale, because it names
branches, not commits ([PRD 018](018-a-chain-of-branches.md)).

### Group

A named pattern over file paths in a [chain](#chain), such as specs or wiring. Each layer of the
chain reads its files group by group, under each group's title.

### Quiet line

A changed [row](#row) inside a [hunk](#hunk) the open layer shows, which another layer claims. It
stays in place, in faint ink with no wash, so the hunk still reads as code. A run of 8 or more such
rows folds to one line instead — see [PRD 006](006-narrative-review.md).

### Split

A function, a method or a constant holding a function whose changed lines more than one layer
claims, so the reviewer reads half of it in one layer and the rest in another. adiff finds them in
TypeScript and TSX — see [PRD 006](006-narrative-review.md).

### Coverage

How much of a [branch](#branch)'s rows a [layers](#layers) accounts for. A layers that skips half the
diff is worse than no layers, because it reads as complete.
