# PRD-006 — Layers review

> Reading a diff in the order an agent chose to explain it, instead of alphabetically by file.

- **Status:** `active` — an agent writes a layers on the command surface, a reviewer walks it in the
  terminal
- **Owner:** TBD
- **Last updated:** 2026-11-30

## Problem Statement

A diff is presented in file order, which is the order the filesystem happens to sort in. The agent
that wrote it knows the actual order: this is the new type, this is the code that uses it, this is
the migration, and these forty lines are mechanical. The reviewer rebuilds that order by reading
everything and inferring it — the most expensive way to acquire something the author already had.

## Solution

An agent can write a [layers](CONTEXT.md#layers) over its own diff: an ordered set of parts, each
with prose and the code it refers to. adiff reads a branch in that order when one exists, and in
file order when it does not. A layers is an accelerator, never a requirement.

A layers is pinned to the commit it describes and carries a version. When the code moves on, the
layers is reported as stale rather than quietly presented as current — a confident narration of code
that no longer exists is worse than no narration.

## User Stories

1. As a `reviewer`, I want to read a large diff in the order it was built, so that I understand
   the change instead of reconstructing it.
2. As a `reviewer`, I want to act on code inside a layers exactly as in the file view — select,
   comment, vouch — so that the layers is a view and not a dead end.
3. As a `reviewer`, I want to know when a layers describes code that has changed, so that I do not
   trust a stale explanation.
4. As a `reviewer`, I want to know when a layers skips part of the diff, so that "I read the layers"
   never quietly means "I read two thirds of the change".
5. As a `reviewer` with no layers, I want the file view unchanged, so that nothing depends on an
   agent having bothered.

## Implementation Decisions

### Owns

The layers record, its versioning and staleness, and [coverage](CONTEXT.md#coverage) of the diff.

### Does not own

The shape of the review terminal around the layers ([PRD 003](003-review-terminal.md)); the envelope
and error conventions the layers commands answer in ([PRD 007](007-command-surface.md)); anchoring
inside one ([PRD 002](002-diff-and-anchoring.md)).

### Public contract

- **A layers is an ordered set of parts.** A part is prose, code spans, or a mix; the reviewer sees
  the file name of whatever code they are looking at.
- **A layers is pinned to a commit and carries a version.** A new version supersedes its parent
  rather than replacing it.
- **Status is derived, never stored.** A layers is current when its commit matches, superseded when
  a later version exists, and stale when the commit has moved on or the code under a span has
  changed. Nothing writes a status field.
- **A layers goes stale when the code under a span changes, not only when the commit moves.**
  `layers set` records what each span's lines read, and `layers show` answers `outdated`: every
  span whose lines read differently now, with its layer, its path and its lines. `stale` is true
  while any span is outdated. An agent that edited a file after writing its layers, without
  committing, was told the layers were current while their spans pointed at other code, because only
  the commit was compared.
- **`layers set` names every TypeScript function a layer boundary cuts through.** In a `.ts` or
  `.tsx` file two or more layers share, a function, a method or a constant holding a function whose
  changed lines more than one layer claims is a [split](CONTEXT.md#split). `layers set` answers
  `split` with each one's path, name, lines and layers, and `layers show` gives back what the last
  `layers set` found. An agent set spans counted on the committed text against a file it had since
  rewritten, coverage came back complete, and one function was read half in layer 2 and half in
  layer 11. The layers are still written; a split is a warning, not a refusal. Other languages are
  not checked yet.
- **Coverage is the fraction of the branch's rows a layers's spans account for.** A layers can be
  reported as covering the whole diff, and one that does not says so.
- **A comment on code a layer explains names that layer in the hand-over.** A layers goes stale as
  soon as the code moves, and such a comment asks for exactly that code to move, so the agent is
  told which layer it will have to rewrite. The layers are read when the comment is taken, so the
  title handed over is the one they carry then — see [PRD 004](004-comment-delivery.md).
- **A layer may name the commits it explains.** A layer with a [range](CONTEXT.md#range) shows its
  own diff instead of a slice of the branch's, and its counts and coverage are that diff's. A
  document whose layers carry ranges is a [stack](CONTEXT.md#stack), owned by
  [PRD 017](017-a-stack-in-one-review.md).
- **A layers is optional and additive.** Every behavior in PRDs 001–005 works identically with no
  layers present.
- **An agent writes a layers for its own worktree.** `adiff layers set --file <file|->`
  takes a summary and ordered layers, each a title with prose and spans of files. adiff assigns the
  version, the parent, and the commit; the agent supplies only the argument.
- **A span has a [side](CONTEXT.md#side), and the side decides which changed lines it holds.** A
  span may say `"side": "old"` or `"side": "new"`, and one that says neither is on the new side. A
  new-side span holds an added line by its new line number, and a removed line by where that line
  sat in the new file: the new line number of the nearest row after it in its hunk that has one, or
  of the nearest row before it when none follows. A span over new lines 255 to 265 therefore holds
  the lines deleted from inside that code. An old-side span holds removed lines by their old line
  numbers and never holds an added line. A file the branch deletes has no new lines, so a span on it
  counts old line numbers whatever side it says. No span holds an unchanged line. Every count, every
  coverage figure, the terminal and the page decide which layer holds a line by this one rule.
  Spans had no side, and a removed line was held by its old line number against spans written in
  new line numbers: lines deleted at old 259, 261 and 320 of one file showed up in an unrelated
  layer that owned new lines 259 to 320, and a layer claiming old lines 582 to 592 also took another
  layer's added lines 585 to 592. `layers show` gives a span back with `"side": "old"` when it is on
  the old side, and with no side when it is on the new side.
- **The answer to writing a layers is its coverage.** `layers set` and `layers show` both answer
  with `total` hunks, `covered` for those whose every changed line a layer holds, `partial` for
  those a layer holds only some of, the `uncovered` runs of changed lines no layer holds, and the
  `vanished` paths a layer points at that the branch does not change. `uncovered` names every such
  line, one run at a time: added lines as runs of new line numbers, and removed lines as runs of old
  line numbers carrying `"side": "old"`, so an agent can copy each run into a layer and claim exactly
  those lines. A removed line a new-side span holds by its place in the new file is covered. A
  layers cannot be written without being told what it skipped.
- **Each layer counts the lines it adds and removes.** `layers set` and `layers show` give every
  layer `added`, the added lines its spans hold, and `removed`, the removed lines its spans hold, by
  the same rule that decides which lines a layer claims for coverage and which lines the terminal
  shows in it. A client that summed the whole
  diff of every file a layer touches counted a file three layers share in full three times, so a
  layer of 88 lines read as 2,600. A line two layers both claim counts in each, because each of them
  shows it. The `not in any layer` layer counts the lines no layer claims.
- **The `not in any layer` layer is marked as such.** Every layer `layers set` and `layers show`
  report carries `unclaimed`, true only for the layer adiff adds for the lines no layer claims. A
  client that found it by its title would take an agent's layer of the same name for it, and would
  lose it the day the title is reworded.
- **Coverage counts changed lines, not overlap.** A span earns a hunk only by holding every line
  that changed in it; unchanged context inside a span counts for nothing, and a span reaching past
  the diff adds nothing. `uncovered` names contiguous runs of changed lines on their own side, so it
  reads as the line numbers a reviewer would otherwise have to find alone.
- **The summary is the first thing the reviewer reads.** An agent is asked for a summary and the
  terminal never showed it: it reached the store, it came back out of `layers show` as JSON, and
  the person the layers were written for never saw a word of it. It sits above the numbered layers,
  wrapped to the rail, and a long one is cut to three lines and marked, because the layers
  underneath are what the reviewer moves through.

- **A layer is a card: what it is called, what it says, and the files it covers.** The rail listed
  layers, and a layer opened to show its prose — but the files it covered were a list nobody could
  stand on, so the reviewer moved through layers with one pair of keys and through files with
  another, and the rail never said which of a layer's files had been read. A card carries its
  number and title, its note under that, and its files as rows of their own.

- **Moving in the rail moves from file to file, whatever the rail is showing.** Reading is done a
  file at a time — read it, mark it, take the next — and that is the same motion whether the files
  are grouped by folder or by layer. Moving past the last file of a layer lands on the first file
  of the next, because a layers is a reading order and the order runs through it.

- **A card says how much of it has been read.** Every layer shows how many of its files are marked
  reviewed against how many it covers, and each file says whether it is one of them. The same line
  carries the layer's added and removed line counts, so the reviewer sees how much reading is left in
  it, not only how many files. A reading
  order that cannot show progress through itself is a table of contents, not a plan.

- **The rail always says where the reviewer is.** Exactly one row of the rail carries the cursor:
  the file being read, in the layer it is being read in. A layer folded shut carries the cursor on
  its title row instead, because a rail that shows nothing reads as a review that has not started.
  A file two layers both claim is marked in the layer the reviewer is standing in, and not in the
  other, so the rail can say which of the two is being read.

- **Reading the branch again lands the rail on the file being read.** The layers can be rewritten
  between one reading and the next, so the layer a file belongs to is worked out from the layers
  that just arrived, never from the position the old ones gave it. The layer holding the file opens.

- **A layers opens at the first file of its reading order.** Not at the first file of the diff, and
  not wherever that file happens to sit in the order. A first layer that names nothing the branch
  changed, or that is prose only, is skipped over rather than landed on.

- **The file counter counts stops on the walk.** A file named by two layers is two stops, and the
  counter says which one the reviewer is on, so pressing next always moves the count by one.

- **A layer with nothing left in the diff says so, and keeps its note.** A layer whose spans name
  only paths the branch does not change shows, under its title, that there is nothing in this diff
  and which paths it pointed at, followed by its note. The note has nowhere else to go: with no
  file to scope to, the diff can never show it.

- **What the reviewer chose to look at survives a reload.** Reading the branch again put the rail
  back on the layers, so a reviewer who had switched to the files lost that every time they pressed
  reload. Which of the two the rail is showing is the reviewer's choice, and only the layers
  arriving where there were none before makes it adiff's.

- **A branch with a layers reads by layer.** The review terminal replaces the file tree with the
  layers's numbered layers and their file counts; moving to a layer scopes the diff to that layer's
  runs, and one key switches back to the file tree. The hunks no layer claims appear as a final
  layer, `not in any layer`, so a layers can never hide code from the reviewer.

- **A layer shows the lines it claims, not every line in the runs or the files it names.** Eleven
  layers over one file drew that file's whole diff eleven times, with the layer's prose landing in a
  different place each time and the reviewer left to work out which part they were meant to be
  reading. Changed lines a shown file holds that this layer does not claim are drawn as one line
  saying how many there are and which layer explains them, when they sit in a hunk this layer
  claims nothing of, or when they make a run of 8 lines or more inside a hunk it does — a reading
  order written one layer to a commit splits a long run between layers, and a layer that shows the
  whole run because it claims one line of it is the same file over again.

- **A short run another layer claims stays where it is, drawn quiet.** Inside a hunk this layer
  shows, a run of fewer than 8 changed lines another layer claims keeps its place, its line numbers
  and its sign, in faint ink with no wash and no syntax colour. Folding every such run turned a
  three-line `import { … } from` into one line, a fold, and two lines, and a new file split between
  four layers into a fold every few lines; the hunk could no longer be read as code. The faint ink
  keeps this layer's lines the ones that stand out.

- **Moving to a layer puts the cursor on the first line that layer claims.** A layer whose runs sit
  at line 1,600 opened at line 800 and left the reviewer to find it, which is the work the reading
  order exists to save.
- **A layer's title is readable in full.** The rail wraps a title over as many lines as it needs.
  The layer number leads the first line and the file count closes it. Nothing is cut off, because a
  title the reviewer can only half read is a title that cannot be checked against the code.
- **A layer opens to show its prose.** The same keys that fold the file tree fold a layer: one opens
  the layer under the cursor, the other closes it. An open layer shows its prose under the title,
  wrapped to the rail and set back from it. A layer whose author wrote no prose says so.

### A layer may hold sublayers

Some tickets are too big for one pull request. An agent that writes each layer as a pull request
ends up with fourteen layers for three tickets, and the rail cannot show which layers belong
together. So a layer may hold [sublayers](CONTEXT.md#sublayer), and a layer that holds them is a
[ticket](CONTEXT.md#ticket).

- **Nesting is one level deep.** A ticket holds two or more sublayers, and a sublayer holds none.
- **A ticket has a title and a note, and its code lives in its sublayers.** In the document a ticket
  carries `"layers": [ … ]` where a plain layer carries `"spans"` or `"blocks"`. A sublayer is a
  plain layer in every other way: a title, a note, and spans or blocks.
- **`layers set` refuses a nesting it cannot use, and the reason names the fix.** A ticket with
  fewer than two sublayers is told to add a second or to write the layer plain, with its own spans.
  A sublayer that holds `layers` is told to list them under its ticket. A ticket that carries spans
  or blocks is told to move them into a sublayer. Each reason names the layer by its address and
  its title, and the refusal is `MalformedLayers`, as for any other document adiff cannot use. A
  ticket may carry a `ref` and a `parent`, one pull request read in parts; [PRD 017](017-a-stack-in-one-review.md)
  owns that ticket and its sublayers.
- **Every layer has an address.** Plain layers and tickets are numbered in the order the document
  lists them: 1, 2, 3. A sublayer is numbered under its ticket: 2.1, 2.2. The `not in any layer`
  layer takes the number after the last. A document with no ticket numbers its layers as before.
- **The reading order runs through a ticket's sublayers in order.** `layers` in the answer of
  `layers set` and `layers show` lists every layer a reviewer reads, in reading order, with a
  ticket's sublayers standing where the ticket stood. Each carries the fields a layer carried
  before, with the same meaning, and its `address`. A sublayer also carries `ticket`, the number of
  its ticket, and `sublayer`, its place under that ticket counting from 1. A client that has never
  heard of a ticket draws the same list and gets a reading order that works.
- **`tickets` in the answer lists the tickets, each with its sublayers rolled up.** A ticket
  carries `number`, `address`, `title`, `note`, and `layers`, the positions of its sublayers in the
  answer's `layers`, counting from 1. A rail draws a ticket's row from `tickets` where it meets the
  first layer whose `ticket` is that number, then that ticket's sublayers, then each sublayer's
  files. A document with no ticket answers an empty `tickets`.
- **A ticket's counts are its sublayers' counts.** `files` is every path its sublayers name that
  the branch changes, each once. `added` and `removed` are the sums of its sublayers' counts, so a
  line two sublayers both claim counts twice, as it does for two layers. `covered` and `partial`
  count the hunks its sublayers cover together. `vanished` is every path they name that the branch
  does not change. `outdated` and `split` are the document's outdated spans and split functions
  that touch one of its sublayers, and `stale` is true while `outdated` holds any. `sublayers`
  counts its sublayers.
- **A ticket is done when every sublayer is done.** Where `layers show` says what was read, a
  ticket carries `read`, the files read in every one of its sublayers that names them, `done`, and
  `sublayersDone`, how many of its sublayers are done. It carries `open` and `stand` for the open
  threads its sublayers hold, each thread counted once.
- **`topLevel` counts the numbered entries.** It is the number of plain layers and tickets, with
  the `not in any layer` layer left out: the 4 in "Layer 2 of 4". That layer takes the address
  after the last entry, so a client drawing it names it rather than saying "Layer 5 of 4".
- **An empty `layers` beside spans is a plain layer.** A serializer that writes `"layers": []` on
  every layer is read as if it had left the key out. With no spans or blocks beside it, an empty or
  null `layers` is still a ticket with no sublayers, and refused as one.
- **A layer number in an answer is a position in `layers`.** `outdated[].layer`, `split[].layers`,
  a row's `layers` and `quietIn` in `patch show`, and a comment's `layers` in `comment list` all
  count from 1 through the answer's `layers`, as they did before. The address to show for position
  `n` is `layers[n - 1].address`. In a document with no ticket the two are the same number.
- **A command that takes a layer takes its address.** `file review --layer 2.2` marks the file read
  in that sublayer. A whole number names a plain layer. A whole number that names a ticket is
  refused as `LayerIsTicket`, because a file is marked read in one layer, and the refusal lists
  the ticket's sublayers by address and title. An address nothing carries is `UnknownLayer`, which
  lists the addresses that exist.
- **Coverage counts the sublayers' spans.** A ticket claims no lines of its own, so `covered`,
  `partial`, `uncovered` and the `not in any layer` layer read a nested document exactly as they
  read the same spans written flat.
- **The hand-over names the sublayer.** A comment on code a sublayer explains carries `layer`, the
  sublayer's title, as a comment on a plain layer's code carries that layer's. Every comment that
  carries `layer` also carries `layerAddress`, and one on a sublayer's code carries `ticket`, the
  title of the ticket above it.
- **The screen calls a sublayer a part where it counts them.** "Part 2 of 3" and "1/3 parts" are
  what a reviewer reads. The answer says `sublayer`, because `parts` already names the files of a
  layer.

### The rail draws a ticket above its sublayers

The terminal drew a nested document as fourteen flat rows numbered by position, so the reviewer saw
"6" where the agent was told "2.3". Everywhere the terminal names a layer it now names its address.

- **A ticket is a row of its own.** It carries its number, its title, and a line that rolls up its
  sublayers: files, added and removed lines, and how many parts are read, as `1/3 parts`. A ticket
  whose parts are all read takes the check in place of its number. While it is folded shut, the line
  also carries the count and mark of the loudest open comment on its parts' files, counted as the
  file rows count them, because the rows that would show it are hidden. An open ticket shows no
  count, because each file row under it shows its own.
- **A ticket's parts sit under its title, set in.** Each part is a full layer row numbered by its
  address, 2.1, 2.2. A closed part shows its count line under its title, and an open one its files,
  set in under the part's title. The parts' titles line up under the longest address the rail
  holds, so 2.9 and 2.10 start their titles in the same column.
  An open ticket shows its note under its count line, cut to two lines, because a ticket has no code
  for the diff to show the note beside.
- **Folding works one level at a time.** On a part, the key that closes a layer closes the part, and
  pressed again it closes the ticket. The key that opens a layer opens a closed ticket first, then the
  part. A ticket folded shut with the cursor inside it carries the cursor on its title row, as a layer
  does. Moving onto a part opens its ticket.
- **Moving file to file runs through a ticket's parts in order,** and on to the next layer, because
  the parts stand in the reading order where the ticket stood.
- **The header says where the reviewer is.** While the rail shows layers, the header reads
  `layer 2 of 4 · part 2 of 3  3 of 7 in layer 2.2` in a part and `layer 3 of 4  1 of 2 in layer 3`
  in a plain layer. The first count runs to the answer's `topLevel`, and the second is the file's
  place in the layer being read. In the `not in any layer` layer it reads
  `1 of 2 not in any layer`. The file tree's header keeps `file 3 of 7`.
- **Every count of layers is the answer's `topLevel`.** The branch list's `LAYERS` column and the
  bug report's `reading order` line count a ticket once, so a document of three entries reads
  `3 layers` however many parts its ticket holds. The terminal takes the number from the answer.
- **Finishing a layer names what comes next.** Marking the last unread file of a layer adds
  `Layer 2.2 read · next 2.3 Accept flow in the web app` to the message that names the marked file. When that finishes a ticket, it reads
  `Layer 2 read · next 3 Roles and permissions`, because the whole ticket ends there. A ticket that
  comes next is named by its first part. With nothing after it, the message is `Layer 4 read`, and
  once every file is read it is `every file reviewed`, as before. `M`, which marks and moves on, adds
  the same words. Finishing the `not in any layer` layer adds nothing after `marked <path>`, because
  that layer has no address on screen.
- **Lines another part explains name it by address.** A folded run reads `layer 2.1 explains them`.
- **A stack draws the same way.** In a [stack](CONTEXT.md#stack) each part lists the files of its
  own diff and names its commits under its title, so a file two parts change sits under both, and
  each part counts and marks its own reads. [PRD 017](017-a-stack-in-one-review.md) owns what a
  ranged layer shows.
- **A part whose code changed loses its check, and so does its ticket.** A file read before its code
  changed is no longer read ([PRD 005](005-vouching-and-progress.md)), so the part goes back to its
  number and its count, and its ticket goes back to its number with one part fewer read.

### Prose sits beside the code it describes

A layer is an ordered list of blocks: prose, then the code that prose introduces, then more of
each. Reading a layer in the terminal presents them in that order.

- **Prose about deleted code sits beside the deleted code.** A prose block anchors to a line, and
  a line was looked for on the new side of the diff only. A file the branch deletes has no new
  side, so everything an agent wrote about the code it removed was dropped without a word — the
  case a reviewer most needs told, because deleted code cannot be read for intent. A line is looked
  for on the side that has it.

- **Prose renders in the diff, above the code it introduces.** Each prose block anchors to the
  first line of the code block that follows it, and prose written after the last code block anchors
  below that block's last line. Prose the layer wrote about a file the branch does not touch is
  dropped.
- **Prose rows carry no line number and no diff sign.** They are not part of the file, so they take
  no number in the gutter, and a selection cannot include them. Line numbers, comment anchoring and
  gap expansion read the code rows only, so a comment written under a prose block anchors to the
  code line it sits on.
- **The file view stays plain.** Prose belongs to a layer, so the file tree view shows the diff
  alone.

### A stale layers is shown, and says so

A layers records the commit it was written against. Once the branch moves past that commit, the
terminal keeps rendering the layers and marks them stale in both places a reviewer looks: the layers
column on the worktree list, and the head of the rail.

The mark at the head of the rail wraps to the width of the pane, so the sentence reads in full at
any terminal size rather than stopping part way.

The layers stay visible because the reading order survives a commit that the line numbers do not. An
agent that adds a test to the last layer has not invalidated the argument, and collapsing to the flat
file view would throw away the only explanation of the change on the grounds that part of it aged.
What the reviewer loses is the guarantee that each layer still covers what it claims, so the mark
tells them to trust the shape and check the lines.

The answer from `layers set` and `layers show` names the commit the layers was written for and the
commit the branch is on, and says a new revision is needed. Writing one supersedes the old.

### Deferred decisions

| Decision | Trigger |
| --- | --- |
| Whether a superseded version can be read back | Someone wanting to diff two versions of the argument |
| Whether a sublayer carries its own pull request link or branch | A ticket whose sublayers are opened as separate pull requests, and a reviewer who wants to go from the rail to one of them |
| Whether layers are worth their cost at all | This PRD shipping and surviving a real 90-file review |

## Testing Decisions

Covered at the two boundaries ([ADR-003](../adr/ADR-003-blackbox-testdriver.md)): the command
surface in `src/testing/layers.test.ts` and `src/testing/a-ticket-read-as-sublayers.test.ts`, the
terminal in `src/testing/layers-rail.test.ts` and
`src/testing/a-ticket-in-the-rail/`.

- An agent writes a layers and a reviewer reads back the same layers in the same order.
- A layers that claims one of two changed files reports the other as uncovered, on writing and on
  reading.
- A layer claiming one line of a four-line change reports the rest as uncovered and the hunk as
  partial, rather than counting the hunk covered.
- A layer claiming only unchanged context covers nothing.
- Writing a layers again supersedes the previous version and records its parent.
- A layers is reported stale once the branch moves past the commit it describes.
- A layers is reported stale, with the span named as outdated, once the code under that span
  changes in the working tree, and a change under one layer's span leaves the other spans current.
- Writing layers that cut a TypeScript or TSX function between two layers names the function, its
  lines and both layers as a split, and layers that keep every function whole name none.
- A layer pointing at a path the branch does not change is reported as vanished.
- Reading a branch with no layers fails as `NoLayers` rather than answering with an empty one.
- The terminal lists numbered layers with file counts instead of the file tree, scopes the diff to
  the selected layer, groups unclaimed files under `not in any layer`, and switches back to the tree
  on one key.
- A layer title longer than the rail wraps rather than truncating.
- Opening a layer shows its prose and keeps the file count on the title line; closing it hides the
  prose again; a layer with no prose says so instead of opening onto nothing.
- A branch with no layers shows the file tree, unchanged.
- A layer's prose renders above the code it introduces, in the order the layer lists its blocks,
  with no line number, and switching to the file tree leaves the diff plain.
- A comment written on a line below a prose block comes back from `comment take` against that
  file and line.
- A layer folded shut with the cursor inside it carries the cursor on its title row.
- Reading the branch again after the layers were rewritten leaves the cursor on the layer that now
  holds the file being read.
- A layers whose first layer names nothing in the diff opens at the first file of the reading order.
- A file two layers both claim counts as two stops of the walk, and only the layer being read is
  marked.
- A layer whose spans name nothing in the diff says so in the rail and shows its note.
- Each layer reports the added and removed lines its own spans hold, and a line two layers claim
  counted in both.
- A layer whose new-side span covers the code around a deletion counts the removed lines, and a
  layer whose new lines share the removed lines' old numbers does not.
- The terminal shows those removed lines in the layer around the deletion.
- A span with `"side": "old"` counts the removed lines at its old line numbers and none of the added
  lines at the same numbers, and `layers show` gives it back with its side.
- A removed line no layer holds comes back in `uncovered` by its old line number with
  `"side": "old"`.
- The rail's count line for a layer carries its added and removed line counts.
- Only the layer adiff adds for unclaimed lines is reported as `unclaimed`.
- A document whose second layer holds three sublayers answers five layers in reading order,
  addressed 1, 2.1, 2.2, 2.3 and 3, and one ticket naming positions 2 to 4.
- A ticket's files, added and removed lines are those of its sublayers together.
- A ticket with one sublayer, a sublayer that holds layers, and a ticket that carries spans are each
  refused with a reason that names the layer and the fix.
- A nested document covers the diff exactly as the same spans written flat.
- `file review --layer 2.2` marks the file read in that sublayer only; the ticket counts one
  sublayer done, and is done once every sublayer is.
- `file review --layer 2` on a ticket is refused, naming its sublayers.
- A comment on code a sublayer explains is handed over with the sublayer's title, its address and
  its ticket's title.
- The rail draws a ticket's row with its number, title and `0/3 parts`, its parts under it
  numbered 2.1 to 2.3, and folds the ticket shut on a second press of the closing key.
- A ticket folded shut shows the count of open comments its parts hold, a comment on a deleted line
  of a part's file among them. An open ticket shows no count.
- A second press of the opening key on a ticket it just opened opens the part.
- The header reads `layer 2 of 3 · part 2 of 3  1 of 1 in layer 2.2` in a part,
  `layer 3 of 3  1 of 1 in layer 3` in a plain layer, and `1 of 1 not in any layer` in the files no
  layer claims, with no `file 5 of 5` beside any of them.
- The branch list reads `3 layers` and the bug report `reading order: 3 layers` for three entries
  whose ticket holds three parts.
- Marking the last file of a part reads `Layer 2.1 read · next 2.2 …`, and marking the last file of
  the last part reads `Layer 2 read · next 3 …` and gives the ticket its check.
- Marking the last file of a plain layer before a ticket reads `Layer 1 read · next 2.1 …`, with `m`
  and with `M`. Marking the last layer reads `Layer 3 read` with nothing next. Marking the last file
  no layer claims names the file alone.
- A part whose file changed after it was read goes back to its number, and its ticket reads
  `2/3 parts`.
- A ticket of ten parts starts the titles of 2.9 and 2.10 in the same column.
- A run another part claims names that part by its address.

## Out of Scope

- Generating a layers. adiff stores, checks and reads; the agent writes.
- Editing a layers from the terminal.
- Layers that span branches.
- Commenting on a layer rather than on lines. Comments stay anchored to code.

## Further Notes

The layers domain had no caller for as long as this PRD sat in draft. It has one now:
`layers set` and `layers show` on the command surface, and the layer rail in the review terminal. The
coverage rule is the load-bearing part — an agent narrating its own diff has every incentive to
narrate the flattering two thirds of it, so adiff computes what the layers skipped rather than
believing the layers, and shows the remainder to the reviewer whether the agent named it or not.
