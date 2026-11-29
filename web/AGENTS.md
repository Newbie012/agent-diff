# The page: agent guide

The adiff review page: a branch's review in the browser, read through `adiff serve`. It also shows
review decks, one point per slide with real git diffs, options, chat and line comments. The stack is
TanStack Start, React 19, Tailwind 4, shadcn on Base UI, valibot, oxlint and oxfmt.

## Where this sits

This folder is the `adiff-web` package of the adiff repository. It has its own toolchain: the
root's rules (no comments, Effect, the `adiff/*` lint rules, Node with `--experimental-ffi`) stop at
this folder, and the rules here are `.oxlintrc.json`, `.oxfmtrc.json` and `tsconfig.app.json`.
`.agents/adr/ADR-009-the-page-lives-in-this-repository.md` records why.

The page reaches adiff only by starting `adiff serve` (`src/lib/adiff-process.server.ts`). It
imports nothing from the root's `src/`. adiff owns every number, state, order and rule of a review:
the page draws adiff's answers and shows a write before adiff's answer to it arrives.
`.agents/prd/016-the-page.md` is the contract, and a change to what the page asks of `serve` updates
it in the same pull request.

## Run it

```bash
pnpm install                      # at the repository root, once
pnpm --filter adiff-web dev       # http://localhost:4317
PORT=5000 pnpm --filter adiff-web dev
pnpm --filter adiff-web check     # typecheck, lint and format check
```

A user starts the built page with `adiff web`, which runs the `.output` that `pnpm build` makes
here, copied into the root's `dist/web`.

The port is 4317 unless `PORT` or `--port` names another, and the page fails to start when the port
is taken. A local proxy that passes `--port` works with no change here. Nothing in the page names a
host, so keep links relative.

## Decks

Decks live outside the repo, in `REVIEW_DECKS_DIR` (default `~/review-decks`). A deck folder holds:

- `deck.yaml`: title, the repo the diffs read from, sha → worktree paths, sections, point order.
- `points/<id>.md`: frontmatter (title, short title, section, options, blocks) and the prose.
- `comments.json`, `answers.json`, `status.json`, `revisions/`: the review's state.

The open slide updates without a reload. Every 4s it asks `getPointVersion` for the point's stamp:
the mtimes of `points/<id>.md` and of the spec `file` of each recording block. When the stamp
differs from the view's, the page calls `router.invalidate()`, which keeps scroll, open folds and
drafts. Code blocks read files at a sha, so only the point file matters for them.

A code block names, per side, the pane text and the segments that place it in a file at a sha.
`src/lib/diff.server.ts` turns them into diff rows with real line numbers. A pane with
`segments: []` is not placed anywhere: `/* file */` marker lines split its text into files, and its
rows carry no line numbers, so they take no line comments.

An option may carry its own `blocks`, in the same shape as the point's. The slide shows the blocks
of the previewed option, else the sent one, else the recommended one, and falls back to the point's
blocks when that option has none. An option's blocks take the place of the point's code blocks only;
the point's media, stories and recordings stay above them:

```yaml
options:
  - value: exact
    label: Match the position exactly
    hint: Give the position its own label.
    blocks:
      - kind: code
        summary: The tests read the position exactly
        before:
          label: Today
          text: |-
            /* invite.spec.ts */
                  await expect(banner).toContainText('1 of 2');
          proposed: false
          segments: []
        after:
          label: With this option
          text: |-
            /* invite.spec.ts */
                  await expect(position).toHaveText('1 of 2');
          proposed: true
          segments: []
```

A `wording` block shows renamed text word by word: each row merges `before` and `after` into one
line, with removed words struck through and added words tinted. The server diffs the words, so the
client gets ready-made segments. Use it when titles or copy change by a few words, where a
before/after table would hide the difference. A row with `before: ''` is a new line, as when one
test splits into several:

```yaml
blocks:
  - kind: wording
    title: Renamed tests
    rows:
      - label: Line 83
        before: a guest declines / it shows why
        after: a guest declines / the reason is visible
      - label: Line 19
        before: ''
        after: the list includes a guest / the name and the reply are visible
```

A `media` shot may name the story it was captured from: `story` is that story's Storybook URL
(`http://127.0.0.1:4400/?path=/story/<id>`, the same form a `story` block's `url` uses). The shot's
header then shows an "Open in Storybook" icon link that opens it in a new tab; a before/after pair
shows one link, from the first shot that has a `story`:

```yaml
blocks:
  - kind: media
    shots:
      - label: accepted
        src: media/pr5/accepted.png
        alt: A guest row with the name, the reply and the date
        story: http://127.0.0.1:4400/?path=/story/pages-invitepage-guestrow--accepted
```

A `recording` block shows a test's video, and under it the test's source. `title` is the full test
name: the inner describe, a space, then the test (`when … then …`, without the file's outer
describe). `file` is the spec's path in `repo`, or in `worktree` when the block names one (a PR
whose spec differs from the deck's repo). At request time the server reads that file from the
working tree, finds the test by that name and sends it highlighted with its start line. It starts at
the `test.describe` when that describe holds only this test, else at the `test(`. When the file or
the test is missing, the block shows the video alone. A line comment on the source is stored like a
diff comment on the `new` side: `path` is `file`, `start` and `end` are file lines and `code` is the
selected text, so the deck's reader gets it as a `comment`:

```yaml
blocks:
  - kind: recording
    title: when a guest accepts then the guest moves to the accepted list
    spec: guests.spec.ts
    file: integration/tests/invites/guests.spec.ts
    pr: guest-list-by-reply
    video: media/recordings/guest-accepts.webm
    poster: media/recordings/guest-accepts.jpg
```

A slide that shows 3 or more recording blocks (counting the previewed option's blocks with the
point's) draws them as one compact block instead of one player each: a grid of posters, each
captioned with the test's `when …` line and `then …` line. The grid only joins recordings that sit
next to each other in `blocks`, so it never moves a recording past a block between them; each such
run becomes its own grid, in the blocks' order. Recordings in a row whose `when …` is the same share
one heading, and their tiles show only the `then …` line. The title is split at `>` when it has
one (`when X > then Y`), else at the first `then` after a leading `when `; a title with neither
shows whole. A tile shows the clip's length when the server can read it from the head of a `.webm`
file (its EBML `Duration`), and the count of open comments on the video and on its test's lines.
A slide with 1 or 2 recordings keeps the inline players.

Clicking a tile, or Enter on it, opens the recording in the gallery: the video plays at once
(muted; test recordings have no sound), beside a panel with the `when …` and `then …` lines, the
branch, an icon link that opens the spec at the test's first line in the reviewer's editor (the
editor picked in a review block's key sheet), the test source with its line comments, and the
video's comments, the same ones the inline player shows, timed to the moment the video is paused
at. ← and → move to the previous or next recording of the same grid, and Esc closes the gallery.
Neither arrow moves while the reader types in a comment.

A `review` block is a whole branch's diff, read through adiff: a file tree or the layers rail
beside the selected file's diff, with the review panel on `a`, the same diff, layers, marks and
comments the adiff terminal shows. `base` is optional: without it adiff uses the base remembered by
`adiff base set`, else the branch it is stacked on. `repo` defaults to the deck's repo, and the
branch must be checked out in one of its worktrees. Each file is coloured by its language, picked from its extension or name
(`BY_EXTENSION` in `src/lib/highlight.server.ts`); a file in none of them shows plain. A fenced block in Markdown is coloured in the language its fence names (`embedFence`): Prism's markdown grammar only marks the fence, and colours it in a hook of `Prism.highlight`, which the page does not call. Binary and generated files are listed and
marked, never dropped; an image (svg, png, jpg, gif, webp) shows before and after above its diff.

How it loads: the slide renders at once with a stub for the block; the server starts reading the
block's outline the moment the slide is asked for. The outline is one `adiff patch show --context
all`, `adiff layers show`, `adiff review progress` and `adiff comment list`, run in parallel through
one long-lived `adiff serve` (`ADIFF_BIN`, default `adiff`, split on spaces; it falls back to one
adiff per call when `serve` is missing). The page refuses an adiff older than 0.1.0-alpha.203
(`adiff-version.server.ts`): every call answers with the path and version it found instead, since
an old one does not answer what the page draws (a comment's mark and section, a layer's parts, the
tree's order, the layers a row is in) and rewrites the branch's state without what newer versions
keep there. Every git the page runs, and the adiff it starts, gets `GIT_OPTIONAL_LOCKS=0`
(`git-env.server.ts`), so polling `git status` never holds index.lock while an agent commits. Every file is drawn from that one patch, cached by a
fingerprint of its rows, so the first file is in the outline and its neighbours are prefetched when
the browser is idle. A slide whose outline the server already holds carries it in the page, so a
warm review draws with the page itself.

Live updates: the block keeps an event stream open (`/decks/<deck>/review-events`). adiff's `serve`
watch sends `changed` with `what` changed, from any process: `comments` (a comment or an answer),
`state` (a mark, a read, a settle), `layers`, `watch` (a listening agent's look, twice a second) or
`other` (drafts, remarks). A 2-second check of the branch head sends `moved`, and so does a change
to the worktree's uncommitted files (`watchWorktree`: a recursive file watch, then `git status` with
each changed file's time and size decides), so an agent's edit shows before it commits. The stream
passes `what` on, without `watch`, and the page reads again only the answers it names
(`loadReviewParts`, `review-parts.server.ts`): `comments` reads `comment list`, `state` reads
`review progress` and `comment list`, `layers` reads `layers show` (and the patch again when the
spans moved, since rows carry their layers); any of them reads `layers show` too on a branch with
layers, since a layer's marks and read parts come from it. `other` reads drafts, remarks and the
pull; only `moved` (or a page load, or a new base) reads the patch again. The page lays the fields
it gets over its outline, and the server over the outline it keeps. A write (a comment, a mark, a
settle) does not read the review itself: it waits for the read the stream's word about it brings
(`use-settling.ts`), and reads everything itself only when no word came within 1.5 seconds, so one
change costs one read. Each read runs one at a time, on the page and on the server
(`createCoalesced` in `src/lib/coalesce.ts`): changes that come while one runs share the next, which
reads the patch again if any of them was a `moved`, else every answer any of them named. Without
`serve` the stream falls back to comparing a stamp every 4 seconds, and then names every answer. A
phone drops the stream while it sleeps: when the page comes back after 15 seconds away, or finds the
stream closed, it opens it anew, and every reconnect reads the whole review again, since what
changed meanwhile was never sent
(`use-event-source.ts`). The server ends a stream once, on whichever comes first of the browser
cancelling it and the request aborting: every timer, the file watch and adiff's watch stop, and
nothing is written to it after (`review-events.ts`). A file's rows are cached by its content and base, not the branch head, so
a commit redraws only the files it touched; a file whose read fails is asked for again. A file whose content changes keeps its last rows on screen until the new ones are in (`getLastRead` in `use-review-files.ts`), so an agent's edit, as when it answers a comment, never tears the open diff down to "Reading …" and replays every thread's entrance. A slide
carries the outline the server holds only while nothing it was read from has moved since, and a
failed read is never kept as that outline.

A request the browser closes (it navigated, reloaded, or dropped a page load or a server call)
gets an empty 499 and logs nothing. TanStack Start rethrows the request's abort reason, and its own
copy of h3 logs that as an unhandled 500 before any nitro middleware sees it, so the 499 comes from
a pnpm patch of `@tanstack/start-server-core` (`patches/`). A TanStack upgrade must carry the patch
forward, or drop it once upstream answers an aborted request quietly.

When `adiff serve` stops, every open review's watch hears it and falls back to polling the review.

Line comments, replies, settling, removing and restoring, reviewed marks (`adiff file review`, per
layer with `--layer` for a file two layers share), remarks, drafts and the base all live in adiff,
not in `comments.json` or localStorage, so the terminal and the deck show one review. Every write is
optimistic: it shows at once, reconciles with adiff's answer, and rolls back with a line saying what
did not happen. On somebody else's pull request (`adiff pull show` says `theirs`), a comment is held
as a draft and `C` sends the held notes as one review. The agent collects comments with
`adiff comment take`.

The file tree lists files in adiff's order (`order` in `patch show`), which the page never sorts;
the tree only groups them into folders. "N of M reviewed" counts adiff's `reviewed` against `review
progress`'s `total`. In the layers rail a file several layers share shows only the open layer's rows:
each row of `patch show` names the layers that hold it (`layers`), and the rest fold into a line
naming the first layer adiff gives them ("layer 3 explains them"), or "no layer claims them" when
they have none or only the unclaimed one. A thread's answers are marked read (`comment read`) once
the diff draws that thread, never every thread of the file it is in.

The file on screen always shows in the sidebar, however it was opened (a click, `]`, the panel,
search, a type's definition): its folders open in the file tree, and in the layers rail its layer
opens, with the read layers' row when that layer is read (`revealSelected` in `review-state.ts`,
run on every state change). Only a change of file reveals it, so the reader can close its folder or
layer afterwards.

A renamed or copied file names the file it came from in its header (`← old/path`). Git pairs files by
content, so a new package's boilerplate may come out as renamed from a package the branch removes;
such a file with no changes says so where its code would be ("Moved from … with no changes"), and
the layers rail shows its rename mark instead of "+0". adiff's own "renamed from" line is not drawn
as a row of code.

A file's header shows the lines its diff on screen adds and removes (`+12 −3`), as adiff counts
them: `patch since`'s for the change since review, the open layer's part (`parts` in `layers
show`) in the layers rail, else `patch show`'s for the file; the phone's line over the code says
the same. The file tree keeps its width for names.

A layer's numbers come from `adiff layers show`, never from the page: its `+added −removed` (on its
row, on the next-layer card and in its intro) are the changed lines inside that layer's own spans,
so a file three layers share adds only its part to each; `done` says the layer is read, which marks
it `✓` and folds it with the read layers; `unclaimed` marks the `not in any layer` layer, and its
count is the "N changed lines are in no layer" notice. Each layer's `parts` give a file's own lines
in it, which its file rows show. `file review` answers with the layers after the mark: the page
lays them over the outline at once, and says "Layer 3 read" when that answer calls the layer done
and the layers before it did not. Only the "2/3" read count adds a mark still on its way.

The file tree draws only the rows in view and a few past each edge (`useRowWindow`): every row is
`h-6`, and padding stands for the rows not drawn, so the scrollbar and the remembered scroll are
those of the whole tree, however many files the branch has. The cursor is kept in view by its
index, as its row may not be drawn.

The folders the top of the tree sits in stay pinned above it (`review-tree-pins.tsx`), as the diff
pins its scope: an overlay the rows scroll under, chosen slot by slot from the tree's rows (slot k
holds the k-th open folder around the row under it), at most 5 deep. When a pinned folder's last row
reaches the bottom of the stack, the folder slides up under the one above it. Clicking one scrolls
the tree to that folder, and the cursor kept in view stays clear of the folders it would sit under.

Unchanged lines the context leaves out fold into one row each, at the top and bottom of the file
too, saying how many lines it hides. Its ↓ opens the next 20 after the code above it, its ↑ the 20
before the code below it, and "Show all" the rest; a fold of 20 or fewer has one button, and a fold
at the top or bottom has only the arrow toward its code. Each button's tooltip names the lines.
With the diff cursor on a fold, `l` opens 10 of them, or all of a short fold, as the terminal does.
Opened lines are kept per file by their line in the new file (`opened` in the review state), stay
open through `+`, and fold again on `-` or when `F` turns off. More context opens unchanged lines
only, never other changes: in the layers rail, a file other layers share keeps their lines folded at
every context, the whole file too (`+` past 60 lines, or `F`), as the terminal does. The "Other
layers" switch is what shows them.

A refresh brings the review back where it was. Each block keeps its place in `sessionStorage`
under `review-deck-review|<deck>|<point>|<block index>|<branch>`, with the branch head it was read
at: zoomed or not, the selected file, files or layers (`s`), the cursor, folded folders and layers,
hidden read files, the panel, the diff cursor, context, opened folds and wrap, and the scroll of the diff and of
the file list. It is written on every key, at most every 250ms while scrolling, on `pagehide` and
when the tab is hidden. sessionStorage, not the URL: the place changes on every key and scroll, and
keeping it out of the URL leaves the browser's history to the slides, so back and forward still move
between slides, and a copied link opens at the start of the review. Moving to another slide keeps
the file and scroll for when you come back, but closes the zoom. The entry is read through a valibot
schema once the page has hydrated, so a corrupt or older entry is ignored. When the stored file is
no longer in the diff, the block opens the first file of adiff's order whose path comes after it (the last one when none does),
at the top. When the file is there but its rows changed, the diff opens at the line nearest the one
that was at the top; when they did not, at the same pixel. The restored diff shows in place, without
the slide a tap gives it on a phone, and for 3 seconds, or until the reader touches the page, it
puts that line back whenever the rows change height (fonts, wrapped lines, a phone's thread cards).
Until that place is back the review is hidden (`data-restoring`, set by a head script when a
kept entry exists, lifted by the restore or after 4 seconds), so a phone that reopens a closed tab
never sees the file list and "Reading …" on the way.

The scope a line sits in stays pinned above the diff, as in the terminal and VS Code's sticky
scroll: the class, then the function, then the block. adiff chooses it, not the deck: each file in
`adiff patch show` carries `enclosedBy`, one number per line of the file as it is in the worktree,
naming the line that opens the innermost scope around it (0 for none), and the terminal pins its
own chain from the same function. The pinned lines are an overlay at the top of the diff's scroll
area, under the file header: they take no room in the page, so the code scrolls under them and no
row ever moves when the stack grows or shrinks. They are chosen slot by slot, as VS Code does: the
line in slot k is the k-th scope around the row under that slot's top edge, and a line that opens a
scope joins the stack once its row slides under the slot. So the first row that shows below the
stack always has the chain adiff gives it. When the row after the innermost pinned scope reaches the
bottom of the stack, that pinned line slides up under the one above it, pixel by pixel, rather than
popping. It keeps at most 4 lines: past 4, the outermost line ends in `⋯` and the 3 innermost follow
it, as the terminal does. A deleted or binary file pins nothing, and an older adiff without
`enclosedBy` pins nothing. The pinned lines have the diff's row height, gutter, syntax colours and
row tint (an added line stays green), with a 1px `border` and a shadow under the last one, and pan
sideways with the code. Clicking one scrolls the diff so that line is the first row under the lines
that pin above it; a line folded away by the context first widens it to the whole file, and a line
another layer's fold hides opens in place (`widenedTo`). `S` turns
the scope on and off, kept per viewer in `localStorage` (`review-deck-review-prefs`). Each animation
frame reads the scroll once and moves the pushed line with a transform; the rows' offsets are
measured once per file and again only when the rows resize. The diff's `scroll-padding-top` follows
the pinned height, so moving the cursor never leaves it under them, and a refresh that finds the
rows changed puts the remembered line under the lines it pins.

A line opens in the reviewer's editor from the diff, with no server round trip: `e` opens the
cursor row, a ⌘ or ctrl click on a line number opens that line, and an icon that shows over the
sign on hover does the same. Each is a link to the file in the worktree the branch is checked out
in (`worktree` in the outline, a real path): `vscode://file/<path>:<line>:1` by default, or Cursor,
Windsurf, Zed (`zed://file/<path>:<line>`) or JetBrains (`idea://open?file=<path>&line=<line>`),
the editors the terminal knows that open from a URL, in its order. For VS Code, Cursor and Windsurf
the page first opens the worktree folder (`vscode://file/<worktree>`), then the line 400ms later,
so the file lands in a window with the project open and its types resolve; a window that already
holds the folder is only brought forward. Zed and JetBrains get the line alone. The editor is picked at the foot
of the key sheet (`?`) and kept per viewer in `localStorage`. A removed line opens the nearest line
of the new file below it, else above it; a deleted file opens nothing.

Asking for a reading order (`layers ask`: Reorder, "Write them", `L`) files a comment in adiff,
which has no comment about a whole branch: it sits on the first line of the first file and opens
"About this branch, not about this line." adiff answers such a thread
with `about: "branch"` (`isAboutBranch`, from `toThread` in `adiff-answers.ts`): it is drawn on no
line, marks no file, and shows in the review panel as "Reading order" without that sentence.

`T` turns the page: every thread that needs you fills the middle in place of the diff, one scroll,
and `T` again brings the diff back as it was left (`lead` in the review state). The file tree and
the review panel stay where they are, so only what scrolls changes. The scroll is the threads in
Waiting on you, Answered, not settled and The branch moved past these, in the panel's order, with
those names heading their runs; the strip on top names the section the cursor is in and how many
are left. The pile is fixed when the page turns (`pile`): a thread settled in it folds to one grey
line where it stood, a thread answered back stays where it is, and the panel keeps every pile
thread in the section it had, greyed once handled, counting only what is left. One number, "N
left", is the same in the header's switch, the panel's headline and the last line of the scroll.
Turning back to the threads keeps the pile while any of it is left, at the thread the cursor was
on, else builds a new one. A phone has no threads view.

Each thread is the comment card the diff draws, with the code it is about inside it, as diff rows
in the diff's colours (`thread-code.server.ts`): for a thread whose lines changed or left the diff,
the change under it since it was written, found as the branch's commit at the comment's time,
diffed against the worktree, and the hunk that removed its lines, six rows at most, your lines
marked in the gutter; for a thread still on its lines, those lines now; your old lines alone when
nothing is found. The threads view answers `j`/`k` (thread to thread, passing settled lines), `]`/`[`
(section to section), `d` (settle, then the next thread; ignored for 300ms after the cursor moved,
so a double press cannot settle the next one unread), `R` (reply) and `↵` (the thread in the diff,
at its line or where it was; `esc` there comes back to it). The cursor is one: the panel's row, the
scroll's card and the file tree's file move together, and a card the cursor reaches is read. Settle
what is read is not offered there, since scrolling past a card is not reading it.

Comment marks are the terminal's, and adiff decides every one: each comment in `adiff comment list`
carries its `stand`, which the page only draws: `○` not picked up (`filed`), `◎` picked up, no
answer (`waiting`), `●` answered, not settled, `◉` waiting on you (`asked`), `✓` settled. A file in
the tree shows `comment list`'s `files` entry for it (its open comments drawn on lines and the
loudest mark); a layer shows its own `open` and `stand` from `layers show`, and a file in a layer its
part's, and the rail falls back to `✓` when the file is read. The count goes in the tooltip ("2
comments · the loudest answered"), not on the row. In the diff the mark sits in a gutter column
before the line numbers, on every row whose new line number falls inside a drawn thread's lines;
where threads overlap, the one listed first in the panel's order shows. A settled thread shows `✓`,
a removed one or one adiff says the branch moved past (`movedPast`) shows nothing, and a held draft
counts as not picked up. In the layers rail only the threads whose `layers` hold the open layer are
drawn and marked; the others are simply not in that layer. Every mark has a tooltip and an
sr-only label with the terminal's words.

What the block does that the terminal does (`has`), does differently (`partial`), lacks
(`missing`), or leaves to the browser (`N/A`):

| Terminal                                                    | Key                             | Deck                                                                        |
| ----------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------- |
| File tree, move, next and previous file                     | `j` `k` `]` `[`                 | has                                                                         |
| Mark reviewed, and mark and go on                           | `m` `M`                         | has, kept in adiff                                                          |
| Hide read files                                             | `f`                             | has; in the layers rail a file leaves a layer once its part there is read   |
| Show or hide the file list                                  | `t`                             | missing; `z` zooms instead                                                  |
| Close and open a folder                                     | `h` `l`                         | partial: layers only; folders open on click                                 |
| Layers rail, summary, read counts, stale banner             | `s`                             | has; a branch map instead of the summary                                    |
| Ask for a new reading order                                 | `L`                             | has                                                                         |
| Layer prose and notes in the diff                           | `I`                             | partial: the intro over its file, each piece over its file, not in its rows |
| Coverage                                                    |                                 | partial: "not in any layer" lists what no layer claims                      |
| Review panel by state, unread counts                        | `a`                             | has                                                                         |
| Every thread that needs you, one scroll                     | `T`                             | has; the deck's own, not in the terminal                                    |
| Settle, settle what is read, reply, remove and restore      | `d` `D` `R` `X`                 | has, in the panel and on each thread                                        |
| Answers marked read when shown                              |                                 | has                                                                         |
| Read order of the panel, hide settled                       | `O` `f`                         | missing                                                                     |
| Remarks: accept, reply, dismiss, restore                    | `A` `R` `X`                     | partial: in the panel, not drawn on lines                                   |
| Drafts on somebody else's pull request, send                | `C`                             | has; reword and drop in the panel                                           |
| Ask the agent, or to redraft a note                         | `i`                             | missing                                                                     |
| Base picker, automatic base                                 | `b` `ctrl+x`                    | has                                                                         |
| Open the pull request                                       | `p`                             | has                                                                         |
| Search the branch                                           | `/`                             | partial: opens the file, not the line                                       |
| Diff cursor, first and last line, next change, next comment | `j` `k` `g` `G` `}` `{` `n` `N` | has, after `Tab`                                                            |
| Select, select the change, grow, comment, send              | `v` `V` `shift+↓↑` `c` `ctrl+s` | has                                                                         |
| Grow from the other end, half page                          | `o` `ctrl+d` `ctrl+u`           | missing                                                                     |
| Wrap, more or less context, whole file, open a fold         | `w` `+` `-` `F` `l`             | has; a fold also opens from its buttons                                     |
| Scope above the diff                                        | `S`                             | has, from `patch show`'s `enclosedBy`                                       |
| Pan sideways                                                | `>` `<`                         | N/A: the browser scrolls                                                    |
| Key sheet, back                                             | `?` `Esc`                       | has, from the header's "? Keys"; no key bar                                 |
| Open the line in an editor                                  | `e`                             | has, as an editor link                                                      |
| Copy                                                        | `y`                             | N/A: the browser copies                                                     |
| Command palette, preferences, bug report, reload, quit      | `ctrl+p` `,` `ctrl+b` `r` `q`   | N/A                                                                         |
| Redraw when anything changes                                |                                 | has: pushed through `adiff serve`                                           |

```yaml
blocks:
  - kind: review
    branch: guest-list-by-reply
    base: guest-list # optional
    repo: ~/code/invites # optional, defaults to the deck's repo
```

The old shape, with `base: { sha, label }`, `head` and `files`, still renders: `base.label` is the
ref, and `head` and `files` are ignored because adiff reads the branch as it is now.

An option's blocks replace the point's `review` blocks as they replace its `code` blocks.

On a phone (767px wide or less) the review shows one screen at a time: the file list, the diff or
the review panel (`data-phone-view`, from `focus` and `isPanelOpen`), each filling the pane, with a
back button in its own header. Opening a file from the list, search or the panel shows the diff. A
floating bar (Files and Review tabs and Search; on the diff, the previous and next file, Reviewed
and Comment) stands in for the keys, and "⋯" opens a sheet with every key's action as a button,
plus starting or taking over an agent and the theme; both run the key through the same code
(`press` from `useReviewKeys`), so they never differ from the keyboard. The bar hides while the
reader scrolls a list down (only scrolls that follow a touch or the wheel count), and while a sheet
or the comment box is open. A new comment's box floats just above the keyboard (`NewComment`,
placed from the visual viewport). A tap on a line number selects the line, a tap on another grows the selection, a tap on
the one selected line clears it, and Comment writes on it. A quick sideways swipe on the diff moves
to the next or previous file when the code is already scrolled to that edge (or wrapped); swipes
from the screen's edge are left to Safari. In the home-screen app, which has no Safari around it,
a swipe from the left edge goes back a screen as iOS apps do (`use-edge-back.ts`): the screen
follows the finger over the one it goes back to, and goes back past a third of the width or on a
flick. Tapping a screen's title scrolls it to the top, as the status bar does for a page. Marking a
file, a swipe to another file and going back tick the haptic engine (`tapHaptic`: Safari has no
vibration API, but a tapped `<input type=checkbox switch>` ticks). Taps have no grey flash or
double-tap delay, controls give no callout or selection on a long press, the page never bounces
behind the review's own scrolling, and a text box is at least 16px so Safari does not zoom into it. A tap on a name shows its type, as Safari sends a tap
as a mouse move first. A review opened on a phone for the first time wraps its lines. The ⋯ sheet's Diff group ends in a slider
for the code's size, 10 to 20px (14 by default), kept per viewer with the review's preferences
(`codeSize`); it sets `--code-size` on the page, which the diff and its pinned scope read
(`code-size`), and keeps the line at the top of the diff where it was.

The server functions' CSRF check matches the page's origin against the request's `Host`, not its
URL: a local proxy may start the server on 127.0.0.1, and a phone that opens it by LAN address
(`pnpm dev --host 0.0.0.0`) sends no `Sec-Fetch-Site` over plain http.

A review also opens from a link, with no deck: `/review?worktree=<path>`, or
`/review?repo=<path>&branch=<branch>`, each with an optional `&base=<ref>`; `/` with the same query
redirects there. Any agent can hand over `<the page's address>/review?worktree=$PWD`, then collect
what the reviewer writes with `adiff comment take --worktree . --wait 6900` in the
background, as it would from the terminal (`skills/adiff-web/SKILL.md`). The page is the same
review block, filling the window with no zoom. Like a slide, it carries the outline the server
already holds, so a review opened before draws with the page, and the fresh read starts with the
page request. It rides the deck/point/branch target every review
call carries: the deck is `~` and the point is `repo=…&base=…` (`src/lib/adhoc-review.ts`), and
`src/lib/review-target.server.ts` sends `~` to the link's repo instead of a deck. The server runs
git and adiff in whatever repo a link names, so a link may only name a repo under
`REVIEW_REPO_ROOTS` (colon-separated, default the home directory).

Hovering a name in a review block's diff shows its type, as an editor does: after 250 ms on an
identifier in a TypeScript or JavaScript file (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`,
`.cjs`), on an added or unchanged line, a card under it shows TypeScript's quick info (the
declaration, type or signature, syntax-coloured), its JSDoc (prose, then each tag as a row: the server sends
`documentation` and `tags` apart), and where the name is defined as `path:line`, a file in
`node_modules` named by its package. A name imported from another file shows the declaration it points to, not the
import. When the definition is a file in the review, the location is a button: it opens that file,
widens the context to the whole file if the line is folded away (opening it in place when another
layer's fold hides it), and puts the diff cursor on the line. Otherwise the location is plain text. Removed lines, other languages, strings and comments
show no card, and nothing shows while the answer is on its way or when there is none.

How it works: the page asks `loadTypeHover` (`deck`, `point`, `branch`, `path`, `line`, `column`)
only on hover, and cancels the request when the pointer leaves. The server finds the worktree the
branch is checked out in, the same files `adiff patch show` reads, and needs a `tsconfig*.json` or
`jsconfig*.json` between the file and the worktree root. It asks a `tsserver` child process, from
the worktree's own `node_modules/typescript` when there is one, else the deck's. tsserver picks the
project the way an editor does, following a solution-style `tsconfig.json` to the referenced config
that holds the file. One tsserver runs per worktree and holds every project it has opened; it stops
after 10 minutes without a hover, which frees its memory (about 1 GB for a large frontend). It
only reads: no automatic type acquisition, no emit, no logs. Answers are kept per worktree, branch
head, file mtime, line and column. Each hover waits at most 5 seconds; an answer that comes later
is still kept, so the next hover on that name is instant. The first hover on a large repo starts
TypeScript, which can take 20 seconds, and shows nothing until it is ready. Any failure (no
worktree, no config, no TypeScript, a crash) shows no card and logs nothing.

A GitHub pull request link in a slide's Markdown (`https://github.com/<owner>/<repo>/pull/<n>`, also
with `/files`, `/commits`, a query or an `#anchor`) shows the pull request's state before its text,
as GitHub's own links do: a merged, open, draft or closed icon, with a tooltip naming the state and,
for an open or draft one, the review decision ("Open · approved"). A link whose text is only the
number (`[#2882](…)`) or the bare URL shows the title then the number in `subtle`; any other text
gets the number after it unless it already names it. The slide never waits for this: once it is
drawn, the page sends every pull request link it shows in one `loadPullStates` request. The server
runs `gh pr view <n> --repo <owner>/<repo> --json state,isDraft,reviewDecision,title,number`
(`GH_BIN`, default `gh`) at most 4 at a time, shares a call already running, and keeps each answer
for 60 seconds; the page keeps them as long. A link `gh` cannot read (no auth, unknown pull request)
renders as a plain link. Every other link renders as before. An open, non-draft pull request also carries a badge after its state icon: a green check when it is approved, a red changes-requested mark when changes were requested, and nothing while a review is still required.

The page has three themes, warm (the default), black and light, on `<html data-theme>` from
`src/lib/theme.ts`; the reviewer picks one at the foot of the key sheet or in the phone's ⋯ sheet,
and it is kept per viewer in `localStorage` (`review-deck-theme`). DESIGN.md has the tokens.

Who answers the review (the header's listener status) is read once as the review opens and after
each act on it (start, stop, save), then comes over the review's event stream: the server reads it
again when adiff's watch names `watch` (an agent looked for comments) or `state` (an agent took
one), and on a 2-second timer only while it turns with time (a look counts as listening for 5
seconds; a headless run may end), and sends it only when it differs from the last one sent. "N
waiting" counts the comments adiff marks `filed`; "An agent is working on N" counts those it took
lately that adiff marks `waiting`. A comment the agent took reads as seen in its card.

A headless agent the page started can be taken over: while it runs, "Take over in your terminal"
(the agent menu, or the phone's ⋯ sheet) copies a command that reopens its session in a terminal,
told to carry on with the review, then stops the headless run. The session id comes from the run's
log (`session_id`, `thread_id` or `sessionID` in its first events, `readSessionId`), and each agent's
`resume` template in `src/lib/agents.ts` names how to reopen it (Claude Code and Cursor
`--resume`, Codex `resume`, OpenCode `--session`). An agent without one, or a log that names no
session, gets the plain terminal command instead, a fresh session that joins the review.

The layers rail (`s`) reads as a reading plan. On top, a map of the branch: one segment per layer,
sized by its files and filled as they are read. Layers that are fully read fold into one row
("2 layers read"), except the one the cursor is in, which never folds away under it; `h`/`l` and a
click open and close that row like a layer (`READ_LAYERS` in `src/lib/review-tree.ts`, built by
`foldReadLayers`). Each layer shows its size from the files' `added` and `removed` counts, which
the outline carries for every file without loading its rows. On the last file of a layer, the
next layer shows as a card in place of its row. A question from the agent (`◉`) puts an "Up next"
card above the layers, pointing at the first layer adiff reads it in (the thread's `layers`).
Marking the file that finishes a layer says so in a toast ("Layer 3 read · Next: Invitations and
reminders", `getDoneSaid` in `src/lib/layer-done.ts`), from the layers `file review` answers with. Files the order names that left the diff show struck through under
the layer's note.
A branch with no layers yet still answers `s`: a "No layers yet" notice opens above the file tree,
with "Write them" (or `L`), which asks the agent as Reorder does (`adiff layers ask`) and reads
"An agent is writing layers" until they come. The tree stays under it, so the reader keeps going.
When the first layers arrive, a reviewer still in that notice gets them in place, on the file being
read, so the diff does not move; one who went back to the tree gets a toast, and `s` shows them
(`wantsLayers` in the review state, `useLayersArrive`).
The rail asks for a new order when the current one no longer covers the branch: "Order is out of
date" when adiff calls it stale, or "N changed lines are in no layer" when `layers show` reports
`uncovered` spans (`unclaimedLines` in the outline). Reorder (or `L`) shows as asked at once and
stays so until the order changes (`useOrderAsk`), since the agent may take a while to write it.

A layer opens as a folder does: with `l`, a click, or when the cursor reaches one of its files;
walking past its row with `j`/`k` leaves it closed, so titles can be skimmed. A read layer under the
cursor opens the read-layers row around it rather than leaving its place. The open layer's row is
a card at rest and turns into a full-width band once it pins (`data-stuck`, set on scroll).
A layer may hold sublayers, one level deep (PRD 006): it is then a ticket, with a title and a note
and no code of its own, and its sublayers are its parts, numbered 2.1, 2.2. The screen says "part"
where it counts them ("part 2 of 3", "1/3 parts"); the code says sublayer. `layers show` lists the
parts in reading order in `layers`, each with its `address`, `ticket` and `sublayer`, and the
tickets apart in `tickets` with every count rolled up; the page reads a ticket's files, lines,
parts read, comment mark and read check from there and adds up nothing itself. A layer number in
any answer (a row's `layers`, a comment's `layers`) is a position in `layers`; the page shows
`layers[n - 1].address`, and `file review --layer` takes the address, never the position. In the
rail a ticket is one row (`ticket:<number>`, `getRailEntries` in `src/lib/review-rail.ts`) that
opens with `l` or a click, or while the cursor is in one of its parts, and its parts follow under
it as layers; only a whole ticket folds with the read layers, a read part keeps its place with its
check. The map strip says "Layer 2 of 4 · part 2 of 3", where 4 is adiff's `topLevel`, and names
the `not in any layer` layer rather than numbering it. An open ticket's lead shows under it while
none of its parts is open. On a part's last file the next part is the card ("End of part 2.1 · up
next"); on a ticket's last part, the layer after the ticket ("End of layer 2 · up next"). Reading a
part says "Layer 2.2 read · Next: 2.3 …"; the part that finishes its ticket says "Layer 2 read" for
the whole of it. The `not in any layer` layer goes by its title there too, since it has
no number anywhere else. Over the first file of a ticket's first part the ticket's intro lists its parts,
and the part's own intro waits under it as a line until the ticket's is folded; a part's intro
names its ticket ("Layer 2.2 · part 2 of 3 in Team invitations"). Another part's lines in the
gutter read `L2.1`, and the phone's file counter "3 of 7 in layer 2.2".
On a phone, "All layers" in the map strip opens a sheet with every layer (dialog `layers`), a
ticket's parts set in under it. The sheet always shows the parts, so the ticket's row reads as open
and leaves the comment marks to them. A tap opens that layer in the list, and a part's ticket with
it. Every phone sheet closes with a swipe down (`attachSheetDrag` in `src/hooks/use-sheet-drag.ts`):
from its header, or from its list when the list is at its top. It follows the finger, stretches a little
when pulled up (from its header, or a list with nothing to scroll) and springs back, and closes past
a quarter of its height or on a flick; a shorter pull springs back. Toasts sit above the phone's floating bar (`toast-spot`).

A point with `options: []` is info only: with no entry in `status.json` it sits under Resolved.

## The thread card

A thread under its lines leads with where it stands: the gutter's mark and a word in its colour
(Not picked up, Picked up, Answered, Waiting on you, Settled; `thread-head.tsx`), from adiff's state
for a review thread. Your first message and the newest exchange stay whole and the middle folds into
"N more messages". While the agent works on a thread it took, adiff's `doing` line shows in place of
the answer; a question with `choices` offers them as one group of answers under it
(`thread-answers.tsx`): a row each that wraps, numbered, or one segmented row when every answer is
short. A click sends that answer as your reply, and so does its number key on the thread the diff
cursor is in; a trailing "(recommended)" leaves the label and shows as a green Recommended under it,
and the reply field reads "Or write your own…". The phone's sheet draws the same group at 44px rows
with no numbers. Settle is outlined, and filled
only on the thread the diff cursor is in; nothing is settled while the agent has not answered. A
settled thread is one row with the start of what you said, and opens in place.
adiff follows a thread's lines through git's diff from the version it was written on: when those
lines were only reworded, it places the thread at the change and reports it `outdated`, which the
card shows as Code changed with the old lines. When the code is gone or changed past rewording,
adiff says the branch moved past it (`movedPast`): the page never draws it on a line and lists it
only in the review panel, under "The branch moved past these". The panel's sections are adiff's
(`section` on each comment), in the terminal's order: remarks, held, asked, filed, with, answered,
moved on, settled, removed, dismissed.
The review panel (`review-panel.tsx`, `panel-sections.tsx`, `panel-parts.tsx`, `use-panel.ts`)
is the reviewer's list of what needs them. Its top line names adiff's two counts from `comment
list`'s `counts` ("1 question · 4 answers to read"), never added up and never counted by the page;
an adiff that does not answer `counts` gets no top line. On somebody else's pull request it names
the remarks still to decide and the notes held for the author, the lengths of the lists adiff gives
(`panel-headline.ts`). The phone's Review badge is the questions waiting on you there, or the
undecided remarks here. Remarks, Waiting on you, Picked up and Answered rows show where the thread
is and when, then its newest message on two lines; held notes, Not picked up and moved-past rows show
one line under where. A row reads the agent's newest words once there are any, and what you said
before that. Nothing is bold: a row holding something unread or undecided is in the text colour,
the rest grey. No row has an avatar, and only the moved-past pile marks its rows, since it holds
threads in any state. Settled, Removed and Dismissed fold to one line; opened, a row takes back
what was done (Reopen, Restore). A remark or a held note under the panel's cursor offers Accept,
Dismiss and Reply, or Reword and Drop; a thread's own card holds its actions.
Picking a thread in the panel takes the diff to it (`use-shown-threads.ts`): its file opens, in the
layers rail in the layer adiff reads it in (`layers`, the rail's open layer when it is one of
them), and once the rows are drawn the diff's cursor stands on the thread's line, so its card is the
one whose Settle is filled. A thread with no line, moved past or about the branch, opens in the panel
as the comment card, which reads it, and the diff lets go of its cursor; when the rail is on another
layer the card offers "Show in layer N". `a` gives the panel the keys and `esc` gives them back to
the diff; while the panel holds them, `j` `k` move its cursor (an open card walks with it, closing
on a thread drawn on a line), `↵` opens a card or hands the keys to the diff's card, `d` settles with
a toast that can undo it, and `X` removes. The footer sends what you hold (filled) and settles what
adiff says is read (outlined). On a phone a tap opens the thread as a sheet over the list, with
Settle beside Reply while the thread stands answered or asked; a reply keeps the sheet on its thread,
where Next, filled once nothing is left to settle, moves on, as Settle does. On a phone the
moved-past pile lists its unread threads and folds the read ones under "Read".
On a phone an open thread is one tap target (`phone-thread.tsx`): its state, the count and the
newest message cut to three lines, then "Reply…". A tap opens the whole thread as a sheet, with
Settle beside the reply box; "Reply…" opens it ready to type. Safari raises the keyboard only for a
focus inside the tap, so a hidden field in the card takes it first and the sheet's box takes it
over. Every phone sheet sits above the keyboard (`--kb`).

A layer's note is read where it applies, not in the rail (`layer-intro.tsx`, `src/lib/layer-prose.ts`).
adiff's `layers show` gives each layer's note in pieces (`prose`), each placed at a file and line,
before that line or `after` it. The first piece is the layer's intro; the rail shows only its first
sentence, with "Read the intro", which opens the file adiff places it at. Over that file's code,
under its header, the intro shows as a card: the title, the lead, the rest as points, the sentences
that start with "Read" under "How to read it", the layer's size and how many of its files have a
note, and "Got it", which folds it to one line (kept per branch and layer in the review preferences,
`introsFolded`). Every other piece shows over the code of the file adiff places it in, in the order
of its lines, each saying the line it is placed before or after, and a three-line glyph marks that
file's row in the rail. The page never reads the markdown to decide where a piece goes. The file
header's Notes switch, `I`, or the phone's ⋯ sheet turn all of it off (`isNoted`). Names from code
in a note are set in mono.

## Changed since review

A file marked reviewed whose content an agent changed afterwards is not just unreviewed again.
`review progress` lists it under `since` (adiff 0.1.0-alpha.193 or later: path, when it was marked,
the reviewed blob, lines added and removed, places, and `kept` when git still has that version).
The file list and the layers rail show a grey check in a turning arrow where the check was, the row
reads as unreviewed, and the tooltip says how much changed and when (`since-mark.tsx`). The file
opens on what changed since review: `patch since` gives its rows from the reviewed version to now,
drawn as any file is (`useShownFiles` in `src/hooks/use-since-files.ts` swaps them in for the open
file), under a bar with the facts and a "Since review / Full diff" switch kept per file
(`since-bar.tsx`), which `r` flips for the open file. adiff names the layers whose lines changed (`layers` on the `since` entry), so
only those layers show the file as changed since review; in the rest it reads as reviewed and opens
on its diff, with no bar (`isChangedIn` in `src/lib/since-review.ts`). In the layers rail both views
show the open layer's part and fold the rest, from the `layers` adiff gives each row; in `patch
since` only rows with a new line carry them, so a line removed since review folds as in no layer.
Only rows with a new line take a comment
there, sent as `new:N`: its old lines are the reviewed version's, which adiff cannot place. A mark sends the blob of the version on screen (`file review --blob`), so a file
an agent writes to while it is read stays changed since review. Without a kept version the file
opens on the full diff.

## Comments while an agent works

An agent may change the branch while the reviewer writes, and the diff redraws under them. What is
typed is kept outside the comment box (`src/lib/draft-store.ts`, also in `sessionStorage`): per file
for a new comment, per thread for a reply, per entry in the review panel, so a box drawn again comes
back with its text and the focus. The picked lines follow their rows by line (`new:12`, or `old:40`
for a row with no new line; `use-line-selection.ts`), so rows added above them never move the pick
or the comment it makes. A new comment sends the first and last picked rows (`comment send --from
--to`) and adiff picks the side and lines as the terminal does; it shows at the last picked row
until adiff's answer places it. A held draft is sent the same way (`draft add --from --to`).
On a phone the new comment is a card above the keyboard: a "Line 5" chip, the file, a round close
button, the text and a round send button (`look='phone'` on `CommentForm`).

## Pasting text

Every text box inserts pasted text itself, through `insertPastedText` in `src/lib/paste-text.ts`. Chrome 155 and 156 on macOS silently drop a paste of text another app has just written to the clipboard whenever anything in the browser watches the clipboard (Chromium bug 568453825, fixed in 157). Dictation apps such as Superwhisper hit it on most dictations. The paste event still carries the text, so the box takes it from there and inserts it with `insertText`, which keeps ⌘Z working. A new text box gets `onPaste={insertPastedText}`; the comment form calls it once no image was pasted.

## Commands

- `pnpm dev`: the page on http://localhost:4317.
- `pnpm build`, then `pnpm start`: the built page.
- `pnpm check`: typecheck, lint and format check.
