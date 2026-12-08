# PRD-017 — A stack in one review

> A layer can name the commits it explains, so a stack of pull requests reads as one review: a
> ticket per layer, a pull request per sublayer, and each sublayer showing its own diff.

- **Status:** `accepted`
- **Owner:** TBD
- **Last updated:** 2026-12-08

## Problem Statement

An agent that ships one feature as a stack of pull requests hands the reviewer a stack, not a
branch. The reviewer wants one review: the tickets in order, each ticket's pull requests under it,
each pull request read as its author wrote it.

Layers cannot give them that. A layer explains lines of the branch's final diff, so a line shows in
the layer whose span holds it, in its final form. A test file added by one pull request and edited
by a later one is split across both layers, and neither reads as a whole test. No reading order
over one base-to-head diff can fix that, because the diff no longer holds the first version.

So the reviewer opens one review per pull request instead: eighteen links, eighteen worktrees,
eighteen waits for comments, and no rail that shows the stack.

## Solution

A layer may name a range: the commit it ends at, and the commit it starts from. adiff shows that
layer's own diff, from the one to the other, instead of slicing the branch's diff. Its spans, when
it has any, order the reading inside that diff. A stack of pull requests is then one document: a
ticket per feature, a sublayer per pull request, each naming its pull request's commits.

Everything the reviewer does in a ranged layer happens in that layer's diff. A comment is anchored
to the version of the file at the range's end, and followed forward to the branch's head the way
every comment already is, so the agent finds the code it is about today and answers it by id. A
file is marked read in that layer against its version at the range's end. The rail, the counts, the
read marks and the layer notes work as they do for any layer.

The whole branch stays one press away. Files mode shows the branch's final diff as it does today,
and a comment written there anchors to the head.

Built: ranges, their checks, each ranged layer's diff, comments, held notes, read marks and the
base on the command surface, the terminal and the page.

## User Stories

1. As a reviewer, I want each pull request of a stack shown as its own diff under its ticket, so
   that a file the stack writes twice reads once per pull request, whole each time.
2. As a reviewer, I want one review, one link and one wait for a stack, so that I do not juggle a
   review per pull request.
3. As an agent, I want a comment left in a pull request's layer to name the code it is about now,
   at the head, with the layer's address, so that I can fix it in the right pull request and
   answer it by id.
4. As an agent, I want `layers set` to refuse a range that does not resolve, or a stack whose
   ranges leave a gap, with a reason that names the layer, so that I can fix the document.
5. As a reviewer, when an agent force-pushes a pull request of the stack, I want that layer's read
   marks to lapse and the layers to read as stale, so that I know what to read again.
6. As a reviewer, I want one pull request of a stack read as several titled parts, its types, its
   logic, its wiring and its tests, so that a pull request of one commit does not read as one
   long diff.

## Implementation Decisions

### Owns

- A layer that names a range, and what every client shows for it.
- How comments and read marks behave inside a ranged layer.
- The checks `layers set` runs on ranges.

### Does not own

- Writing the stack, or pushing it. The agent does that.
- Anchoring and following comments (PRD 002); a ranged layer only chooses the version a comment is
  written on.
- Read marks and progress (PRD 005); a ranged layer only chooses the version a file is marked at.
- Plain layers, tickets, sublayers and coverage of the branch's diff (PRD 006).

### Public contract

- **A layer may carry `ref` and `parent`.** `ref` is a commit, or a branch read when the document
  is set, that the layer ends at. `parent` is where it starts; without one it starts at the `ref`
  of the layer before it in reading order. The first ranged layer without a `parent` starts at the
  base set with `adiff base set`, or, when none is set, at the nearest branch below its own `ref`,
  which is the default branch when no other branch sits below the stack.
  `layers set` records both names and the commits they resolved to, and `layers set` and
  `layers show` give every ranged layer back with `ref`, `parent`, `at`, the commit `ref` resolved
  to, and `from`, the commit `parent` resolved to. A `ref` or `parent` that does not resolve is
  refused as `UnknownRef`, naming the layer by its address and title, and the name it gave. A
  `parent` without a `ref` is refused as `MalformedLayers`.
- **A document is stacked or sliced, never both.** When any layer carries a `ref`, every layer that
  holds code must carry one, or `layers set` refuses with `MixedLayers`, naming the layers without
  one. A ticket carries one for all its sublayers, or each of its sublayers carries its own.
- **A ticket may carry the range of one pull request, and its sublayers read that pull request in
  parts.** A ticket with `ref` and `parent` is one link of the stack, as a ranged layer is: the
  rules above (`MixedLayers`, `StackGap`, `stackEnd`, `moved`) see the ticket, name it by its
  address and title, and never its sublayers. Its sublayers carry no range of their own: each has
  spans, in the ticket's diff's line numbers, and reads the rows of the ticket's diff its spans
  hold, as a plain layer reads the rows of the branch's diff its spans hold (PRD 006, the
  [side](CONTEXT.md#side) rule included). `layers set` refuses a sublayer that carries a `ref` or a
  `parent` under a ticket that carries one, as `MalformedLayers`, naming the sublayer and the ticket
  by address and title. In `layers set` and `layers show` every sublayer of such a ticket, and the
  ticket in `tickets`, gives back the ticket's `ref`, `parent`, `at`, `from` and `key`, and each
  sublayer adds `sliced: true`. adiff decides `sliced` from the document's shape alone: `layers
  set` ignores a `sliced` written in the document, so a sublayer with its own `ref` stays a pull
  request of its own. A sublayer's `files` are the files of the ticket's diff its spans name, and
  its `added`, `removed`, `covered` and `partial` count the rows its spans hold. The ticket's
  `files`, `added` and `removed` are its whole diff's, and its `covered` and `partial` the hunks its
  sublayers cover together. `uncovered` names the rows of the ticket's diff no sublayer holds, with
  the ticket's `address`. `layers set` keeps those rows in one more sublayer at the end of the
  ticket, titled `not in any layer` and marked `unclaimed: true`, so the terminal and the page reach
  them in layers mode as they reach any other part. It does not count toward the ticket's
  `covered`, nor in its `sublayers` and `sublayersDone`, so "part 2 of 3" counts the parts the
  agent named. `layers set` drops a sublayer the document marks `unclaimed` or titles
  `not in any layer`, and works the remainder out again. `patch show --layer <ticket>` answers the ticket's diff;
  `patch show --layer <ticket>.<n>` answers that diff's files sublayer `n` names, each row tagged in
  `layers` with the sublayers whose spans hold it. A comment, a held note and a read mark in such a
  sublayer are made in the ticket's diff, at the ticket's `ref`, and belong to the ticket's
  [key](CONTEXT.md#layer-key), as for any ranged layer. A comment or a held note also keeps the
  address of the sublayer it was written in, and counts and shows there while that sublayer still
  names its file and either holds its lines or no sublayer does. Otherwise, as after `layers set`
  renumbers the parts, it counts in the sublayer whose spans hold its lines, else the first that
  names its file. `comment list`, `comment take` and `draft list` name that sublayer in
  `layerAddress`. A read mark in such a sublayer marks the rows its spans hold, so a file two
  sublayers share reads in one and stays unread in the other until it is marked there. A file with
  no changed lines to hold (a binary, a pure rename, a mode change, an empty file) is marked whole
  in the sublayer that names it, as in any ranged layer.
- **A stack has no gaps.** A layer after the first whose `parent` resolves to another commit than
  the `ref` before it is refused with `StackGap`, naming both layers and both commits. The first
  ranged layer may name any `parent`, for a stack that starts above the review's base. A stack
  whose last `ref` is not the branch's head is set, and `layers show` reports `stackEnd` with the
  last `ref`, its commit `at` and the branch's `head`, so a reviewer knows the stack stops short of
  the branch.
- **A ranged layer's diff is `parent..ref`.** `patch show --layer <address>` answers it in the same
  shape as the branch's patch, with `base` the layer's `parent`, `mergeBase` its `from` and `head`
  its `at`. The layer's `files`, `added` and `removed` are that diff's: every file it changes, the
  ones its spans name first, and every line it adds and removes. For a layer without a range,
  `--layer` answers the branch's patch of the files that layer names.
- **Spans in a ranged layer are in its own diff's line numbers.** They order the reading inside the
  layer and are optional; a ranged layer with no spans reads its files in adiff's order and covers
  its whole diff. Coverage is counted per ranged layer against its own diff, with the
  [side](CONTEXT.md#side) rule of PRD 006: `uncovered` names the rows of that diff its spans leave
  out, each with its layer's `address`. A stack has no `not in any layer` layer, since every commit
  of the stack sits in exactly one range. A stack is not checked for split functions, and `shared`
  is 0, because no two ranged layers read the same diff.
- **A comment written in a ranged layer anchors to the file at its `ref`.** `comment send` takes
  `--layer <address>`, and its lines, given as `--start`/`--end` or `--from`/`--to`, are read in
  that layer's diff, as `patch show --layer` numbers them. A comment on removed lines anchors to the
  file at the layer's `parent`. `comment take` and `comment list` report the comment where it sits
  at the branch's head, followed there as any comment is (PRD 002), plus `layerAddress`, `layer`,
  `ticket` and `layerAt`, the commit the layer's `ref` resolved to when the comment was written.
  The name is `layerAt` because `at` already says when the comment was sent. `comment list` also
  gives `layerLines`, the `side`, `start` and `end` it was written on in that layer's diff, so a
  client draws it there while `start` and `end` say where it sits at the head. Replies, answers and
  settling work by id, as for any comment.
- **A thread written in a ranged layer belongs to that layer.** It counts in that layer's `open`
  and `stand` in `layers show`, and in its part of the file, and in no other layer's: the layer
  with the [key](CONTEXT.md#layer-key) it was written under, whatever commit that layer ends at now
  ([PRD 018](018-a-chain-of-branches.md)). It counts there by the lines it was
  written on in that layer's diff, so a later layer that rewrites those lines, which leaves the
  comment with no line at the head, still leaves it counted in its own layer. A comment written in
  files mode belongs to no ranged layer.
- **A note held for the author can be written in a ranged layer.** On somebody else's pull request
  ([PRD 012](012-reviewing-someone-elses-work.md)), `draft add` takes `--layer <address>` and reads
  its lines in that layer's diff, as `comment send --layer` does. `draft list` reports the note at
  its head lines in `start` and `end`, plus `layerAt` and `layerLines`, the side and lines it was
  held on in that layer's diff. `draft send` posts it on the lines where it sits at the head, since
  the forge comments on the branch's diff. A note whose lines a later layer rewrote has no line
  there: `draft send` sends the rest, keeps that note held, and fails with `NoLineAtHead`, naming
  it under `kept`.
- **A file is marked read in a ranged layer at its blob at `ref`.** `file review --layer` takes the
  address as today, and the file must be one that layer's diff changes. The mark is kept per `ref`
  and file, and that layer's `read` in `layers show` lists the file while its blob at the commit
  the `ref` resolves to now is the one marked. A force-push that gives the file another blob there
  lapses the mark, before the layers are set again. A mark in one ranged layer marks the file in no
  other layer, and never in files mode.
- **A mark also records the file's [blocks](CONTEXT.md#block), so reading survives a rebuilt
  stack.** An agent that rebuilds a stack rewrites every commit, may move a file to another folder,
  and may change one test of forty. A mark keyed by commit, path and blob lapsed on all three: a
  reviewer who had read 104 of 231 entries came back to 25 of 216 after a refactor that changed no
  behavior. So marking a file in a ranged layer also records every block of that layer's diff of the
  file, by its text and the line above it, with the blob it was read in, and unmarking it forgets
  them. A file in a ranged layer reads as read while its blob mark holds, or when every block of its
  diff in that layer has been read, in any layer, file or commit. A block is read when each of its
  lines has been read, a line known by its text and the line above it, so a diff that cuts the same
  lines into other blocks still reads them. A file git pairs with another one it removes, and shows
  as a rename, also reads as read when every block of its diff without that pairing is read: a
  reviewer who read the file whole, added in one stack, is not asked again because a rebuilt stack
  shows it as renamed. When some blocks are read and others are not, the layer's `partly` lists the
  file with `read` and `total` blocks, so a client can say `3 of 12 blocks new`, and marking it
  records the rest. A file with no blocks, such as a pure rename, reads as read only by its mark. A
  mark that reaches the store without its lines, written by an older adiff or by a script, is turned
  into lines the next time a review reads the marks, once per mark and blob: from the diff of its
  own commit, against that layer's start when the layer is still in the document, else against the
  commit's first parent, and for a deleted file from the version the commit that deleted it removed.
  Turning them only the first time missed every mark written after that, and a section of several
  commits whose first commit deleted the file left nothing to read.
- **A file a layer deletes is read by its removed lines.** Its blob in the layer's diff is git's
  zero blob, `0000000`, which `patch show --layer` gives and a mark records, so a mark on it holds
  while the layer still deletes the file. Marking it records the lines it removes, so a rebuilt
  stack that deletes the same lines reads it as read, and a mark an older adiff wrote with the zero
  blob turns into those lines too. A deleted file whose mark did not hold had to be marked again
  after every rebuild.
- **Reading a stack's marks costs a diff per layer, not a git call per file.** A file's blob in a
  layer comes from that layer's diff, `patch show --layer` reads only its own layer's range from
  the stored document, and a command given `--worktree` works out the merge base of that worktree
  alone, not of every worktree of the repository. Answers git gives about a commit or a blob by its
  full name never change, so `adiff serve` keeps them for as long as it runs. On a stack of 21 pull
  requests and 215 files, `layers show` took 2.9 s and `patch show --layer` 3.0 s; they take 0.9 s
  and 0.4 s.
- **A file read before says what changed since, in a stack too.** A file of a ranged layer that is
  not read but was read before, by a mark at another blob or by some of its blocks, has a version
  read: its own lapsed mark's blob, else the blob most of its read blocks were read in among those
  git's rename detection pairs with the file in the layer or before it, which may be the file under
  another path or commit, else the blob of a mark its layer holds on a path the
  layer no longer changes, when git's rename detection pairs that blob with the file. A rebuild that
  moved a file and renamed a name in every one of its blocks left no read block to find it by, and
  the file read as new. The layer's `since` lists it with `reviewed`, that
  blob, `added`, `removed`, `places` and `kept`, as `review progress` does for the branch, and
  `changes`: how many of those places only change imports (`imports`), the names swapped one for
  one where a place only renames (`renamed`, each `from` and `to`), and how many places are neither
  (`other`). `patch since --file <path> --layer <address>` answers the diff from that version to
  the file in the layer, as `patch since` does for the branch. A file whose changes are only
  imports and renames is one key from read: the terminal's rail says `renamed` or `imports` in
  place of `3 new`, the page's mark says which names changed, and `m` reads it.
- **Progress counts a stack per layer.** In a stacked review `review progress` adds `stack`: its
  `total` is one entry per file per ranged layer, summed over the layers, and its `read` is how many
  of those entries are marked read now. `reviewed`, `changed` and `total` stay the branch's files in
  files mode.
- **The reviewed count follows the rail.** In the layers rail of a stack, the terminal's header and
  the page's header count the stack's entries: the terminal shows `stack.read` as `1 reviewed`, the
  page `stack.read` of `stack.total` as `1 of 5 reviewed`. In files mode both count the branch's
  files, `reviewed` of `total`, as without layers. A mark on its way shows in the count at once on
  the page, as every mark does.
- **A stacked document sets the review's base.** With no base given by `--base` or set with
  `adiff base set`, the review's base is the first ranged layer's `parent`, so files mode and the
  first layer both start at the stack's bottom. A base the reviewer gives with `--base` or sets with
  `adiff base set` wins over it.
- **A stacked document goes stale when a `ref` moves.** `layers show` reports `stale` and `moved`,
  which names each layer whose `ref` now resolves to another commit than the one recorded: its
  `address`, `title`, `ref`, the commit it `was` and the one it is `now`. A commit on top of the
  last `ref` leaves the stack current, and reported by `stackEnd`. Its layers' diffs stay the
  recorded commits' diffs, and their spans are not checked against the new code until the agent
  sets the layers again. The branch list marks the stack stale by the same rule.
- **The page reads a ranged layer as its own diff.** Its rail lists the files adiff names for the
  layer, opening one draws it from `patch show --layer`, and a bar over the file names the layer's
  address, title and the range's two commits. `moved` and `stackEnd` show as the rail's notice, as
  `stale` does, and a layer whose ref moved says so in its bar. In a ranged layer the page draws
  only the threads written in it, at their `layerLines`, sends a new comment with `--layer`, and
  marks a file with `file review --layer` at the blob on screen, the file's blob at the layer's
  `ref`. On somebody else's pull request a note written there is held with `draft add --layer`, and
  that layer's gutter marks it at its `layerLines`; no other layer's diff marks it. Each `partly`
  entry also names the `lines` of its blocks already read, `new` and `old`, in that layer's diff;
  the page draws those rows faint and the rail names the file's new blocks, `3 new`.
- **Files mode is the branch's diff.** In a stacked review the file tree and its comments work on
  the branch's base-to-head diff exactly as they do without layers: `patch show` without `--layer`
  answers that diff with no row tagged with a layer.

### The terminal reads a stack

- **The layers rail draws the stack as it draws tickets and sublayers** ([PRD 006](006-narrative-review.md)).
  Each ranged layer lists the files of its own diff, so a file the stack writes in two sublayers is
  listed under both. Under each ranged layer's title the rail names its commits as two short hashes,
  `from..at`, seven characters each.
- **Opening a ranged layer, or a file under it, shows that layer's own diff,** as
  `patch show --layer` answers it. A file the stack writes twice reads whole in each sublayer, and
  no line of a ranged layer's diff folds as another layer's: the diff is that pull request alone.
  Gaps open on that layer's version of the file, and the header names its commits after the file's
  place in the layer, `1 of 2 in layer 1.2  4bfcce9..b95676f`.
- **`s` turns to the branch's whole diff and back.** The file tree lists the branch's final diff as
  it does with no layers, and lands on the file that was open; turning back to the layers lands on
  that file in the layer that was open, or in the first layer that changes it.
- **The head of the rail says when the stack moved or stops short.** When `moved` names layers, the
  mark reads `stale, layer 2 moved — press L to ask for a new one`, cut to `stale, layer 2 moved`
  and then `stale` as the rail narrows, and each moved layer's commits turn the attention colour
  with `moved` after them. When `stackEnd` is reported, a muted line reads
  `stack ends at 2039431, before the head at 7c1e0a2`, cut to `stack ends at 2039431` where the
  rail is narrow.
- **A comment written on a ranged layer's diff is sent with that layer.** It anchors to the lines
  the reviewer selected in that diff, as `comment send --layer` does. That layer's diff shows the
  thread under the line it was written on; another layer's diff of the same file does not show it,
  and files mode shows it where `comment list` places it at the head. The rail counts a thread on
  the file row of the layer it was written in. The review panel lists every thread of the branch,
  and places a thread written in a ranged layer by the lines it was written on there: it sits in
  its normal section, never under "The branch moved past these" because a later layer rewrote its
  lines, its row names that layer's line, and opening it lands on that line in that layer's diff,
  from the layers rail or from files mode. `comment list` gives such a thread the same section, so
  the page's review panel places it there too, and the page's threads view counts it in "N left"
  once the agent answers it, as any answered thread.
- **A note held for the author in a ranged layer stays in that layer.** On somebody else's pull
  request, `c` in a ranged layer holds the note with `draft add --layer`, and that layer's diff
  shows it under the line it was written on; another layer's diff of the same file does not. A note
  held for the agent with the `hold` preference keeps its layer the same way, and is sent with it.
- **`m` marks the file read in the ranged layer that is open,** as `file review --layer` does, and
  the rail marks it read there and nowhere else.
- **A partly read file says how much of it is new.** The rail follows its name with `3 new`, the
  blocks of that layer's diff of it not yet read, and its diff draws the blocks already read as
  [quiet lines](CONTEXT.md#quiet-line): in place, in faint ink with no wash, so the new blocks stand
  out and the read ones still give them their place in the file. `m` reads the rest.

### Deferred decisions

- **Ranged layers that read the same file at different versions in one screen.** The terminal and
  the page open one layer's diff at a time; comparing two pull requests side by side waits for a
  reviewer who asks.
- **Mixing sliced and ranged layers.** Refused for now. Revisit if an agent needs a reading order
  over part of a stack's final diff.
- **Branches as refs that move after `layers set`.** A document records them and reports them as
  stale. A [chain](018-a-chain-of-branches.md) follows them on every read instead.

## Testing Decisions

- Through the driver, as every PRD: a branch built as a stack of commits, a stacked document set
  over it, and assertions on what `layers set`, `layers show`, `patch show --layer`, `comment take`
  and the terminal's rail and diff show.
- The terminal's rail lists each sublayer's own files and commits, a sublayer opens on its own
  diff, files mode shows the branch's final diff, a moved ref and a stack that stops short show at
  the head of the rail, and a comment and a read mark made in a sublayer stay in that sublayer.
- A file the stack writes twice reads whole in each sublayer.
- A comment written in a sublayer is taken by the agent at its head lines with the sublayer's
  address, and settles by id. A file the stack writes twice takes a comment in the earlier
  sublayer at that sublayer's lines.
- A file marked read in a sublayer counts in that sublayer only.
- A comment written in a sublayer on a line a later sublayer rewrote counts in its sublayer in
  `layers show`, sits in its normal section of the terminal's review panel and of `comment list`,
  and opens on its line in that sublayer's diff.
- A note held in a sublayer of somebody else's stack names the sublayer's commit and its lines in
  `draft list`, shows in that sublayer's diff only, and `draft send` posts it at its head lines.
- The terminal's header counts the stack's reviewed entries in the layers rail, and the branch's
  files in files mode.
- A force-pushed sublayer lapses its marks and reads as stale.
- A file read in a sublayer and moved to another folder by a rebuilt stack reads as read in its
  sublayer; a file whose rebuild changed one of its two blocks is listed in `partly` with one of
  two read, and marking it reads it whole; unmarking a file read by its blocks takes it out.
- A mark written by an older adiff reads the moved file as read once the stack is rebuilt.
- A file a sublayer deletes, marked on the page, reads as read in that sublayer and in it again
  after the stack is rebuilt, and a mark an older adiff wrote with the zero blob reads it too.
- A mark written into the store after the older marks were turned into lines reads its file after
  a rebuild, and a zero-blob mark on a section whose first commit deleted the file reads it too.
- A file read in one sublayer that a rebuilt stack shows as renamed from a file the same sublayer
  removes, with lines of a read block changed, reads as read in its new sublayer.
- A file read before and rebuilt with a new import path and one renamed name is listed in its
  sublayer's `since` with one place of imports and that rename, `patch since --layer` answers the
  diff from the version read, and the terminal's rail says `imports, renamed` beside it.
- A file read in one sublayer that a rebuilt stack moves to a new path, with a name renamed in each
  of its blocks, is listed in that sublayer's `since` from the version read under the old path.
- A file never read whose first block repeats a block of a test file the reviewer read is listed in
  `partly`, and not in `since` from the test file's version.
- A partly read file is followed by its count of new blocks in the terminal's rail, its read block
  draws without the colours of code there, and `layers show` names that block's lines.
- A stack of branches gets the stack's bottom as its base, and a base set with `adiff base set`
  wins.
- Each refusal (`MixedLayers`, `StackGap`, a `ref` that does not resolve) names the layer.
- The sublayers of a ranged ticket each read their files and rows of the ticket's diff, `uncovered`
  names a row of it no sublayer holds with the ticket's address, and a `not in any layer` sublayer
  at the ticket's end holds it, and is left out of the ticket's `sublayers`. A comment written in
  one anchors at the ticket's `ref` and counts in that sublayer, and in the part that holds its
  lines once `layers set` renumbers the parts; a held note lists that sublayer's address; a read
  mark in one leaves a file another sublayer shares unread there; and a binary file in one reads
  once marked. `layers set` refuses a sublayer with a `ref` under a ranged ticket, ignores a written
  `sliced` and drops a written `not in any layer` part, and a ranged ticket chains with the layer
  after it, with `StackGap` between them, and is named once in `moved`. The terminal folds another
  sublayer's rows in a sublayer's diff and shows a comment or a held note only in the sublayer it
  was written in.

## Out of Scope

- Pushing, rebasing or restacking pull requests.
- A pull request's remote state (reviews, checks) per layer; PRD 012 shows one pull request.
- Ranges that do not lie on the branch's history.

## Decisions taken

1. **A ranged layer's spans are optional.** With spans, they order the reading inside the pull
   request (specs, then skeleton, then logic). Without them, the pull request reads in adiff's file
   order.
2. **A document is stacked or sliced, never both.** Mixing is refused as `MixedLayers`, so a stack
   has one way to read it.
3. **The layers rail is the stack; files mode is the whole branch.** Both stay one press apart in
   the terminal and on the page.
4. **A stack's progress sits beside the branch's.** `review progress` keeps counting the branch's
   files in files mode and adds `stack` for the layers, because a reviewer reads a file once per
   pull request that changes it, and a mark at one pull request's version says nothing about the
   head's.
5. **The stack's bottom is the review's base unless the reviewer says otherwise.** Guessing the
   nearest branch would base a stack of branches on the pull request under the top one, so a
   stacked document's first `parent` beats the guess, and a base the reviewer gives beats both.
