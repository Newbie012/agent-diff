# PRD-014 — A second client on the same review

> Another program on the reviewer's machine reads a branch's diff, layers and comments from adiff,
> and writes comments into it, so the terminal and that program show one review.

- **Status:** `accepted`
- **Owner:** TBD
- **Last updated:** 2026-12-02

## Problem Statement

A reviewer reads some branches in the adiff terminal and some in a review page in the browser. The
page diffed the files itself and kept its line comments in its own file. A comment written in one
never showed in the other, the agent read two queues, and the page's line numbers could disagree
with the terminal's because two programs parsed two diffs.

## Solution

adiff answers a branch's diff as JSON, built from the same parse the terminal draws, so a second
client draws the same rows with the same line numbers. Layers and comments were already commands;
`comment list` also reports the code each comment was written against.

The second client writes comments with the commands an agent already uses. Those comments land in
the same queue `comment take` reads, so the agent has one place to look.

An open terminal shows a comment written elsewhere without a reload, the way it already shows an
agent's answer, and a file marked reviewed elsewhere the same way.

A second client that asks often keeps one adiff running instead of starting one per question:
`adiff serve` answers command after command over one pipe, and tells the client when a review it
watches changes, so the client redraws when something happened rather than asking every few seconds.

A second client draws answers, not rules. Every number, state, order and placement the terminal
works out is a field adiff answers, so a client that only draws them shows what the terminal shows,
and cannot drift from it when a rule changes. What a client keeps is how things look, where its own
cursor is, and the mark it shows before adiff's answer to a write arrives.

Everything the terminal's review does is a command too, so a second client can offer the same
review: the pull request behind a branch, the bases worth comparing against, a search of the
branch, asking the agent for a reading order, marking an answer read, and settling every answer
already read.

## User Stories

1. As a `reviewer`, I want a comment I write in the browser to show in the open terminal, so that
   I can switch between them mid-review.
2. As a `reviewer`, I want a comment I write in the terminal to show in the browser, so that the
   page is not a stale copy.
3. As a `second client`, I want a branch's diff as rows with line numbers on both sides, so that I
   anchor a comment exactly where the terminal would.
4. As a `second client`, I want binary and generated files listed and flagged, so that the file
   tree is complete and I decide what to fold.
5. As a `second client`, I want to know where a comment sits after the head moved, so that I never
   re-find code myself.
6. As an `agent`, I want every line comment in one queue, so that I answer each once.
7. As a `reviewer` in the browser, I want every key the terminal's review answers to, so that the
   page is the same review and not a lesser copy.
8. As a `second client`, I want the scope each line of a file sits in, so that I pin the same class,
   function and block above the diff that the terminal pins.
9. As a `second client`, I want every mark, count, order and placement the terminal draws as a
   field, so that I draw it rather than work it out, and stay in step when the terminal's rule
   changes.

## Implementation Decisions

### Owns

- `patch show`: a branch's diff as JSON, with the scope each line of the new file sits in.
- The terminal noticing comments that another process wrote.
- The `snippet` field of `comment list`.
- `pull show`, `base list`, `branch search`, `layers ask`, `comment read` and `comment resolve
  --read`: the terminal's review verbs that had no command.
- `adiff serve`: one long-lived adiff answering commands and reporting changes to a review.
- The terminal redrawing reviewed marks that another process set.
- The fields that carry the terminal's decisions to a client: a comment's `stand`, `section`,
  `movedPast`, `about`, `settleable` and `layers`; `comment list`'s `files` and `lines`; a layer's
  `parts`, `open` and `stand`; `patch show`'s `order`, row `layers` and row `quietIn`; `since[].layers`; the layers
  `file review` answers with; and `comment send --from --to`.

### Does not own

- Parsing a diff into rows and re-finding an anchor: [PRD 002](002-diff-and-anchoring.md).
- The envelope, exit codes and addressing: [PRD 007](007-command-surface.md).
- Layers and their coverage: [PRD 006](006-narrative-review.md).
- Filing and answering comments: [PRD 004](004-comment-delivery.md).

### Public contract

- **`patch show` answers `patch: {branch, base, head, files}`.** Each file carries `path`,
  `previousPath`, `status` (`added`, `deleted`, `renamed`, `copied` or `changed`), `binary`,
  `generated`, `added`, `removed`, `blob` and `hunks`. `blob` is the [blob](CONTEXT.md#blob) of
  the file's branch side, the one `file review --blob` takes ([PRD 005](005-vouching-and-progress.md)),
  so a client marks the version it drew. Each hunk carries `header`, `scope`, `skipped` and
  `rows`; each row carries `kind` (`context`, `added`, `removed` or `note`), `text`, and `old` and
  `new` line numbers, each left out when the row has no line on that side.
- **Each file in `patch show` carries `enclosedBy` and `scopes`, read from the file as it is in the
  worktree.** `enclosedBy` has one number per line of the file: entry `n - 1` is the line that opens
  the innermost scope line `n` sits in, or 0 when nothing does. That line's own entry names the
  scope around it, so following the numbers to 0 gives the whole chain the terminal pins above the
  diff, outermost last. `scopes` lists `{line, text}` for every line `enclosedBy` names, so a client
  needs no rows to show them, even with `--context 0`. A scope is chosen by indentation as the
  terminal chooses it: the nearest line above with less indentation that is not blank, a comment or
  a closing bracket, and a blank line takes the indentation of the code below it. A deleted or
  binary file has both empty. How many scopes to show, and how to say the dropped ones, is the
  client's.
- **A `note` row is something adiff says about a file rather than a line of it**: binary, renamed
  from, a mode change, an empty file. It has no line numbers and takes no comment.
- **The diff is the one the terminal shows.** The worktree as it is now against the base:
  `--base` when given, else the remembered base, else the branch it is stacked on.
- **`--file` narrows the answer to one file, and `--context` sets the unchanged lines around each
  change.** `--context all` answers whole files. Anything that is not a whole number or `all` is
  refused.
- **A file is generated when git's `linguist-generated` attribute says so, or its name contains
  `.generated.`.** A generated file is listed and flagged, never left out.
- **`comment list` takes `--base`**, so a client reading the diff against a base it names places
  comments against the same one. Each comment carries `at`, the time it was sent.
- **`comment list` reports `snippet`**, the code the comment was written against, beside `start`
  and `end`, which are where that code sits now. `outside` is true when the code is no longer
  found, and the client lists such a comment rather than placing it on a line.
- **An open terminal reloads its comments when another process files one.** The terminal watches
  the review's comments as it watches the agent's answers, and redraws the threads it shows.
- **`pull show` answers `pull: {branch, number, url, state, draft, author, theirs}`** for the
  pull request opened from a branch. `theirs` is true when somebody else opened it, which is when
  comments are held as drafts rather than sent. A branch with no pull request is refused with
  `NoPull`; a forge that does not answer is refused with `ForgeUnavailable`.
- **`base list` answers `bases: [{ref, said}]`**, the refs the terminal offers when `b` is pressed:
  the branch's last few commits first, each saying how far back it reaches, then every other ref.
  The branch itself is never offered.
- **`branch search --term <text>` answers `matches`, `counted` and `left`**, the same ranked
  matches the terminal's `/` shows: changed files first, declarations before uses. `--changed`
  answers only the matches in the files the branch changes, ranked the same way.
- **`layers ask` files the comment the terminal's `L` files**: a request to the agent, worded by
  whether the branch has no reading order, a stale one or a current one. While an earlier request
  is still open, asking again is a reply on it, in the terminal and here alike, so the review holds
  one request about the branch at a time and the panel never lists the same ask twice. A request
  already settled or removed is left alone, and the next ask starts a new one.
- **`comment read --id <id>` marks the answers on a thread read**, as reading them in the terminal
  does, so `unread` falls to 0 for every client.
- **`comment resolve --read` settles every comment whose answers have all been read**, as `D` does
  in the terminal, and answers how many it settled. `--id` and `--read` are one or the other.
- **Each comment `comment list` reports carries `taken`**, true once the agent has collected it
  with `comment take`, so a client marks a waiting comment apart from one nobody has picked up, as
  the terminal's ◎ and ○ do.
- **Each layer `layers show` reports carries `read`**, the files in it already read: the whole file
  marked reviewed, or its part in that layer when more than one layer claims it. The counts a
  client draws ("2 of 3 files read") match the terminal's rail.
- **Each layer `layers show` reports carries `done`**, true once every file in it is read, the rule
  the terminal's rail marks a layer read by. A client that worked it out itself from `read` and its
  own idea of which files were reviewed could call a layer read that the terminal does not.
- **A client draws a layer's numbers from the layer.** `added` and `removed` are the lines inside the
  layer's own spans and `unclaimed` marks the `not in any layer` layer ([PRD
  006](006-narrative-review.md)). Summing the whole diff of every file a layer names counts a file
  that three layers share three times.
- **A client draws a layer's number from its `address`, and a ticket from `tickets`.** A layer
  number in an answer is a position in `layers`, and a sublayer's position is not the "2.2" the
  screen shows, so the client reads `layers[n - 1].address`. A ticket's row, its counts and how many
  of its sublayers are done come from `tickets` ([PRD 006](006-narrative-review.md)), so a client
  never adds up a ticket itself.
- **Each comment `comment list` reports carries what the terminal decides about it.** `stand` is its
  mark: `filed` (○), `waiting` (◎), `answered` (●), `asked` (◉), `settled` (✓) or `gone`, for a
  removed one. `movedPast` is true when the code it was written on is gone from the diff, or changed
  without being only reworded, and `reworded` says the code was only reworded; a comment moved past
  is listed, never drawn on a line. `section` is where the review panel lists it: `asked`, `filed`,
  `with`, `answered`, `movedOn`, `settled` or `removed`. `about` is `branch` for a request about the
  whole branch, such as the one `layers ask` files, and `line` otherwise. `settleable` is true when
  it has answers and all of them are read, which is what `comment resolve --read` settles.
- **`comment list` answers `files` beside `comments`**: each file with comments drawn on its lines,
  with how many are `open`, how many are `settled`, and the loudest `stand` among the open ones, the
  mark the terminal's file tree shows. A comment moved past marks no file: the mark promises a thread
  the reader can find in that file's diff, and no line draws one moved past, so it is read in the
  review panel and nowhere else. A file whose threads are all
  settled is listed with `open` at 0 and `stand` `settled`, so every entry has the same shape; the
  file tree marks a file only while `open` is above 0. `settled` is what the file's header counts. A
  request about the branch marks no file.
- **`comment list` answers `counts` beside `comments`**: `asked`, the comments waiting on the
  reviewer's answer, and `unread`, the other open comments holding an answer the reviewer has not
  read, in any section, the ones the branch moved past included. A client's headline names both and
  never adds them up: a question holds the agent up, and an unread answer does not. A client counts
  neither itself, so the headline and every other client agree on which comments count.
- **`comment list` answers `lines` beside `files`**: one entry per line that a thread is drawn on,
  with `path`, `side`, `line`, how many threads there are `open` and `settled`, and the `stand` the
  gutter shows, the loudest among all of them, settled counting least. A client draws the gutter
  from `lines` and never picks between overlapping threads itself. A comment moved past, or removed,
  is on no line.
- **Each comment `comment list` reports carries `layers`**, the layers it is read in, counting from
  1: those whose spans hold its lines, or, when none does, the last layer holding its file that is
  not yet read there. A request about the branch is in no layer, and a branch with no layers gives
  every comment an empty list.
- **Each layer `layers show` reports carries `open` and `stand`**, its open comments and the loudest
  of their marks, and **`parts`**, one per file it names: `path`, the `added` and `removed` lines of
  that file inside the layer's spans, whether the part is `read`, and its own `open` and `stand`. A
  comment moved past counts in no layer's or part's `open`, for the reason it marks no file; its own
  `layers` still names where it was read, so a client can open that layer beside it. A
  file three layers share is three parts, each with its own numbers. `layers set` gives `parts`
  with the line counts alone.
- **`patch show` answers `order`**, every file's path in the order the terminal's file tree lists
  them: folders before files, each level by name. Each row a layer's spans hold carries `layers`,
  the layers holding it, counting from 1, so a client shows a layer's part of a file and names the
  layer that explains the rest without reading spans itself.
- **Each changed row `patch show` answers carries `quietIn`, the layers that keep it in place.** It
  lists every layer that, when open, draws the row as a [quiet line](CONTEXT.md#quiet-line) rather
  than folding it ([PRD 006](006-narrative-review.md)), counting from 1, and is left out when there
  are none. A client folds a changed row the open layer does not claim unless `quietIn` names that
  layer, so the page and the terminal fold the same runs. adiff decides it on the hunks the terminal
  draws, whatever `--context` asked for.
- **Each file `review progress` lists under `since` carries `layers`**, the layers whose lines
  changed since the reviewer marked it, so a client marks only those layers changed.
- **A file marked reviewed, whole or one layer at a time, stays read in every layer whose lines did
  not change since.** Its marks lapse when the file changes, but `review progress` `parts`,
  `layers show` `read` and the terminal's rail still count its part read in each layer the change
  left alone, so the reviewer re-reads only the layer that changed.
- **`file review` answers with the layers as they stand after the mark**, as `layers show` gives
  them, when the branch has layers. A client draws a layer read, and says so, from that answer
  rather than from its own guess before it.
- **`comment send --from <side:line> --to <side:line>` files a comment on the rows a reader picked**,
  each named as `new:12` or `old:40`. adiff chooses the side and lines as the terminal does for a
  selection: the new side when any picked row has a new line. `--start`, `--end` and `--side` still
  name a range directly. `draft add` takes the same options.
- **`patch since` tags each row with the layers holding it in the file now**, as `patch show` does. A
  row removed since review has no line in the file now, so it takes the layers of the nearest line
  that is, the same rule that names the layers in `since[].layers`, and folds with the change it
  belongs to rather than away from it.
- **`file review --layer <address>` marks a file read in that layer only**, when more than one
  layer claims it, as `m` does on the layers rail. The address is the layer's `address` in
  `layers show` (`3`, or `2.2` for a sublayer), not its position in the list, so a client sends
  `layers[n].address`. A file only one layer claims is marked whole. An address no layer carries is
  refused with `UnknownLayer`, and a ticket's own number with `LayerIsTicket`.

- **`adiff serve` reads one JSON request per line on stdin and writes one JSON line per answer on
  stdout.** `{"id": 7, "args": ["comment", "list", "--repo", "…", "--branch", "…"]}` is answered by
  `{"id": 7, "exit": 0, "answer": {…}}`, where `answer` is exactly the envelope the same command
  prints when it is run on its own, a refusal included, and `exit` is the code it would exit with.
  Requests are answered as they finish, so a client matches answers to requests by `id`.
  An optional `piped` string supplies the command’s stdin, including a theme document for `--file -`.
- **`{"id": 9, "watch": ["theme"]}` watches Appearance across reviews.** A change to the theme
  sends `{"id": 9, "event": "changed", "what": ["theme"]}`. Changes to the review do not trigger it.
- **`{"id": 8, "watch": ["--repo", "…", "--branch", "…"]}` watches a review.** It is answered once
  with `{"ok": true, "watching": <worktree>}`, then with `{"id": 8, "event": "changed"}` each time a
  comment, an answer, a reviewed mark, the layers or the drafts of that review change, from any
  process. A burst of changes is one event. The event names `what` changed, so a client re-reads
  only that: `comments` (a comment or an answer), `state` (a reviewed mark, a read, a settle),
  `layers`, `watch` (an agent looking for comments, every half second while it waits, and a
  [wait](CONTEXT.md#wait) starting) and `other`. A lock file a write holds for a moment is not a
  change, so it is never reported.
  `{"id": 8, "unwatch": true}` stops it.
- **`serve` refuses commands that need their own process or the reviewer's T3 Code session.**
  `review open`, `review pane`, `resume`, `upgrade`, `web`, `mcp`, `install t3`, `t3 review`,
  `t3 send` and `serve` itself answer with `NotServed`. A line that is not a request is answered
  with `BadRequest`, and the pipe stays open.
- **`serve` ends when stdin closes**, and writes nothing on stdout but answers and events.
- **A long-lived adiff remembers what git said for a moment, but never a branch's head.** Whether a
  ref resolves and which commit two branches share are kept for three seconds, as merge bases already
  are, and the repository a worktree belongs to for five minutes. The worktree list, which carries
  every head, is read fresh each time, so a commit or a new branch shows on the next request.
- **An open terminal redraws reviewed marks another process set**, as it redraws comments.

### Deferred decisions

| Decision | Trigger |
| --- | --- |
| A watch that also reports commits to the branch, so a client stops polling for a new head | A client that still polls the head and finds it slow |

## Testing Decisions

At the command boundary: `patch show` on a branch that adds, deletes, renames and changes files,
with a binary and a generated file among them, reports each file's status and flags and each row's
line numbers. `--context all` reports whole files. `comment list` carries the snippet. Following `enclosedBy` from a
changed line in a nested file names the class, the method and the blocks above it; a blank line
takes the scope of the code below it; a deleted file names no scope.

Each new command at the command boundary: `pull show` names the URL and whose pull it is, and
refuses a branch with none; `base list` offers the stacked parent and never the branch itself;
`branch search` finds a line in a changed file, and with `--changed` leaves out the files the branch never touched; `layers ask` files a comment the agent takes;
`comment read` brings `unread` to 0; `comment resolve --read` settles an answered and read comment
and leaves an unread one open; `layers show` names a reviewed file read in its layer, and calls a
layer `done` once all of its files are read; `file review
--layer` marks a shared file read in one layer and not the other.

What the terminal decides, at the command boundary: a line with an open and two settled threads
answers the open one's mark with both counts, and a file whose threads are all settled is listed
with `open` at 0, `stand` `settled` and its settled count; a comment carries its mark, panel section and `movedPast`, and a
request from `layers ask` is `about` the branch; a comment on a layer's lines names that layer; a
layer's `parts` count a shared file's lines in each layer apart; `patch show` lists
files in tree order and tags the rows a layer holds; a file changed since review names the layer
whose lines changed; `file review` answers with the layer it finished; `comment send --from --to`
over a removed and an added row files on the new side.

At the terminal: with the review open, a comment filed through `comment send` shows in the diff
without a key being pressed, and a file marked through `file review` shows marked.

Through `serve`: a branch added while it runs is listed on the next request; a command's answer is the envelope it prints alone; a refusal carries its exit
code; `review open` is refused; a watched review reports a change when another process files a
comment; a line that is not a request is answered and the next request still is.

## Parity with the terminal

[The page](CONTEXT.md#page) is the second client this PRD was written for ([PRD 016](016-the-page.md)). What it does that the
terminal's review does (`has`), does differently (`partial`), lacks (`missing`), or leaves to the
browser (`N/A`):

| Terminal | Key | The page |
| --- | --- | --- |
| File tree, move, next and previous file | `j` `k` `]` `[` | has |
| Mark reviewed, and mark and go on | `m` `M` | has, through `file review` |
| Hide read files | `f` | has |
| Show or hide the file list | `t` | missing; the page zooms with `z` instead |
| Close and open a folder | `h` `l` | partial: layers only; folders open on click |
| Layers rail, summary, read counts, stale banner | `s` | has, through `layers show` |
| Ask for a new reading order | `L` | has, through `layers ask` |
| Layer prose and notes in the diff | | partial: an empty layer's note shows in the rail |
| Coverage | | partial: "not in any layer" lists what no layer claims |
| Review panel by state, unread counts | `a` | has |
| Settle, settle what is read, reply, remove and restore | `d` `D` `R` `X` | has, through `comment resolve`, `resolve --read`, `reply`, `remove`, `restore` |
| Answers marked read when shown | | has, through `comment read` |
| Read order of the panel, hide settled | `O` `f` | missing |
| Remarks: accept, reply, dismiss, restore | `A` `R` `X` | partial: in the panel, not drawn on lines |
| Drafts on somebody else's pull request, send | `C` | has, through `pull show` and `draft` |
| Ask the agent, or to redraft a note | `i` | missing |
| Base picker, automatic base | `b` `ctrl+x` | has, through `base list`, `set`, `clear` |
| Open the pull request | `p` | has, through `pull show` |
| Search the branch | `/` | has, through `branch search --changed`; opens the file at the line |
| Diff cursor, ends, next change, next comment | `j` `k` `g` `G` `}` `{` `n` `N` | has |
| Select, select the change, grow, comment, send | `v` `V` `shift+↓↑` `c` `ctrl+s` | has |
| Grow from the other end, half page | `o` `ctrl+d` `ctrl+u` | missing |
| Wrap, more or less context, whole file | `w` `+` `-` `F` | has |
| Scope above the diff | `S` | has, through `patch show`'s `enclosedBy` and `scopes` |
| Pan sideways | `>` `<` | N/A: the browser scrolls |
| Key sheet, back | `?` `Esc` | has |
| Open the line in an editor, copy | `e` `y` | N/A |
| Command palette, preferences, bug report, reload, quit | `ctrl+p` `,` `ctrl+b` `r` `q` | N/A |
| Redraw when anything changes | | has, through `serve`'s watch |

## Out of Scope

- The browser page itself. It lives in `web/`, speaks only these commands, and
  [PRD 016](016-the-page.md) owns how it uses them.
- Writing layers from a second client. `layers set` exists and is the agent's.
