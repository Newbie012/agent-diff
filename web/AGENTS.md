# The page: agent guide

The adiff review page: a branch's review in the browser, read through `adiff serve`. The stack is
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

## The review

A review opens from a link: `/review?worktree=<path>`, or `/review?repo=<path>&branch=<branch>`,
each with an optional `&base=<ref>`; `/` with the same query redirects there, and `/` alone says how
to open one. A link that names no path (`?worktree=`) is `/` alone. A path that is missing, outside
git or on no branch says which in words, with Try again; a branch that changes nothing against its
base says so in the file list, with a way to compare it against another base. Any agent can hand over `<the page's address>/review?worktree=$PWD`, then collect what
the reviewer writes with `adiff comment take --worktree . --wait 6900` in the background, as it
would from the terminal (`skills/adiff-web/SKILL.md`). Every review call carries the review's place
and branch: the place is `repo=…&base=…` (`src/lib/review-place.ts`), and
`src/lib/review-link.server.ts` turns it back into the repository and base. The server runs git and
adiff in whatever repository a link names, so a link may only name one under `REVIEW_REPO_ROOTS`
(colon-separated, default the home directory).

The review is a whole branch's diff, read through adiff: a file tree or the layers rail beside the
selected file's diff, with the review panel on `a`, the same diff, layers, marks and comments the
adiff terminal shows. Without a base in the link adiff uses the base remembered by `adiff base set`,
else the branch it is stacked on. Each file is coloured by its language, picked from its extension or name
(`BY_EXTENSION` in `src/lib/highlight.server.ts`); a file in none of them shows plain. A fenced block in Markdown is coloured in the language its fence names (`embedFence`): Prism's markdown grammar only marks the fence, and colours it in a hook of `Prism.highlight`, which the page does not call. Binary and generated files are listed and
marked, never dropped; an image (svg, png, jpg, gif, webp) shows before and after above its diff.

How it loads: the page renders at once; the server starts reading the review's outline the moment
the page is asked for. A stacked layer's own diff is read only when the rail opens it. The outline is one `adiff patch show --context
all`, `adiff layers show`, `adiff review progress` and `adiff comment list`, run in parallel through
one long-lived `adiff serve` (`ADIFF_BIN`, default `adiff`, split on spaces; it falls back to one
adiff per call when `serve` is missing). The page refuses an adiff older than 0.1.0-alpha.237
(`adiff-version.server.ts`): every call answers with the path and version it found instead, since
an old one refuses what the page asks (`comment send --base`, `branch search --changed`), does not
answer what the page draws (a comment's mark and section, a layer's parts, the tree's order, the
layers a row is in) and rewrites the branch's state without what newer versions
keep there. Every git the page runs, and the adiff it starts, gets `GIT_OPTIONAL_LOCKS=0`
(`git-env.server.ts`), so polling `git status` never holds index.lock while an agent commits. Every file is drawn from that one patch, cached by a
fingerprint of its rows, so the first file is in the outline and its neighbours are prefetched when
the browser is idle. A review whose outline the server already holds carries it in the page, so a
warm review draws with the page itself. The page then asks for a fresh outline, and the server
answers it with the one it holds while nothing that outline was read from has moved: adiff's files,
the worktree, the branch head, the layers' refs and the merge base (`isKeptCurrent` in
`review.server.ts`). Reloading a review nothing changed in reads nothing again.

Live updates: while the review is shown, the page keeps an event stream open (`/review/events`). adiff's `serve`
watch sends `changed` with `what` changed, from any process: `comments` (a comment or an answer),
`state` (a mark, a read, a settle), `layers`, `watch` (a listening agent's look, twice a second) or
`other` (drafts, remarks). A 2-second check of the branch head, and of the base when the link
names one, sends `moved` (`watchCommits` in `review-commits.server.ts`, an async git that never
holds the server), and so does a change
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
reads the patch again if any of them was a `moved`, else every answer any of them named. An ask
that does not need a fresh read takes the one under way instead (`current`): a page that opens
while the read its own request started still runs waits for that read, not for a second one after
it. Without
`serve` the stream falls back to comparing a stamp every 4 seconds, and then names every answer. A
tab hidden for 10 seconds closes its stream, because a browser keeps only six connections to one
host over HTTP/1.1 and six review tabs left open in the background would hold all of them, so every
read from a seventh would wait. A phone drops the stream while it sleeps anyway, or leaves a dead one
reading as open. When the page is shown again after 10 seconds away, or finds the stream closed, it
opens it anew, and every reconnect reads the whole review again, since what changed meanwhile was
never sent (`use-event-source.ts`). The page does not trust the stream alone: when it is shown again, and
every 30 seconds while shown, it asks for the branch head and the merge base (`loadReviewCommits`,
two async gits), and when either differs from the outline's `head.sha` or `base.sha` it reads the
whole review again, as on `moved` (`use-review-stream.ts`). The server ends a stream once, on whichever comes first of the browser
cancelling it and the request aborting: every timer, the file watch and adiff's watch stop, and
nothing is written to it after (`src/routes/review/events.ts`). A file's rows are cached by its content and base, not the branch head, so
a commit redraws only the files it touched; a file whose read fails is asked for again. A file whose content changes keeps its last rows on screen until the new ones are in (`getLastRead` in `use-review-files.ts`), so an agent's edit, as when it answers a comment, never tears the open diff down to "Reading …" and replays every thread's entrance. When the rows change under the reader (an edit above the view, more context, a fold) or the lines wrap, the row at the top of the diff stays where it was on screen (`useKeptTopRow`): the page notes that row on every scroll frame by its code and the next three rows' (a worktree edit moves the new side's numbers, and a line like `}` repeats), finds it in the new rows, and scrolls by the difference before the browser paints. Safari keeps no scroll anchor, and rows drawn anew leave Chromium's nothing to hold. Rows of another version than the outline's never stay quietly: the header says "Reading the new version…" (`olderRows`), a read that fails or answers another version is asked again after 1, 2, 4 seconds and so on up to 30, and after three such reads the header says the new version did not read. The server keeps a file's rows only under the version they are of, so a read that races a move answers with its own version and is asked again. A page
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
not in localStorage, so the terminal and the page show one review. Every write is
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
the same, then what kind of change it is (a binary or generated file says so). A side with no lines
is left out, so a deleted file reads `−40`, and a layer's file row or size does the same. The file
tree keeps its width for names, and cuts a long one in the middle so the end that tells siblings
apart stays.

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
reaches the bottom of the stack, the folder slides up under the one above it, just ahead of that
row, so a pinned folder always holds the first row that shows under the pins. Clicking one scrolls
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

A refresh brings the review back where it was. Each review keeps its place in `sessionStorage`
under `adiff-review|<place>|<branch>`, with the branch head it was read at: the selected file, files or layers (`s`), the cursor, folded folders and layers,
hidden read files, the panel, the diff cursor, context, opened folds and wrap, and the scroll of the diff and of
the file list. It is written on every key, at most every 250ms while scrolling, on `pagehide` and
when the tab is hidden. sessionStorage, not the URL: the place changes on every key and scroll, and
a copied link opens at the start of the review. The entry is read through a valibot
schema once the page has hydrated, so a corrupt or older entry is ignored. When the stored file is
no longer in the diff, the review opens the first file of adiff's order whose path comes after it (the last one when none does),
at the top. When the file is there but its rows changed, the diff opens at the line nearest the one
that was at the top; when they did not, at that line, the same distance below the diff's top (`offset`).
A row in a chunk the browser has not drawn answers with a box of its own (WebKit's does not match
the chunk), so the restore brings the chunk into view and places the row once it is drawn. The restored diff shows in place, without
the slide-in a tap gives it on a phone, and for 3 seconds, or until the reader touches the page, it
puts that line back whenever the rows change height (fonts, wrapped lines, a phone's thread cards).
Until that place is back the review is hidden (`data-restoring`, set by a head script when a
kept entry exists, lifted by the restore or after 4 seconds), so a phone that reopens a closed tab
never sees the file list and "Reading …" on the way.

Within a visit each file keeps its own place too: leaving a file records its scroll, and opening
it again puts that scroll back (`places` in `use-kept-review.ts`), so `[` after `]` finds the reader
where they left the file. A jump to a line, from search or a type's definition, lands on that line.

The scope a line sits in stays pinned above the diff, as in the terminal and VS Code's sticky
scroll: the class, then the function, then the block. adiff chooses it, not the page: each file in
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
the scope on and off, kept per viewer in `localStorage` (`adiff-review-prefs`). Each animation
frame reads the scroll once and moves the pushed line with a transform. What each row's line opens
and the first row inside each scope are worked out once per file's rows (`scope-plan.ts`); only the
rows of the chunks on screen are measured (`measureGeometry`), again when the rows resize or the
view scrolls past them. A chunk off screen is never measured: the browser skips its rows, and their
boxes do not line up with the chunks around them. Nothing the stack does walks the whole diff:
the pinned lines are looked up inside the file's header. A new or deleted file's empty number
column is set on the file's own box, which holds the rows and the pinned lines, so no `:has()` rule
restyles every row when the stack changes. The diff's `scroll-padding-top` follows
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
holds the folder is only brought forward. Zed and JetBrains get the line alone. The editor is picked in
Settings (`,`, Review › Files) and kept per viewer in `localStorage`. A removed line opens the nearest line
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

What the page does that the terminal does (`has`), does differently (`partial`), lacks
(`missing`), or leaves to the browser (`N/A`):

| Terminal                                                    | Key                             | Page                                                                        |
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
| Every thread that needs you, one scroll                     | `T`                             | has; the page's own, not in the terminal                                    |
| Settle, settle what is read, reply, remove and restore      | `d` `D` `R` `X`                 | has, in the panel and on each thread                                        |
| Answers marked read when shown                              |                                 | has                                                                         |
| Read order of the panel, hide settled                       | `O` `f`                         | missing                                                                     |
| Remarks: accept, reply, dismiss, restore                    | `A` `R` `X`                     | partial: in the panel, not drawn on lines                                   |
| Drafts on somebody else's pull request, send                | `C`                             | has; reword and drop in the panel                                           |
| Ask the agent, or to redraft a note                         | `i`                             | missing                                                                     |
| Base picker, automatic base                                 | `b` `ctrl+x`                    | has                                                                         |
| Open the pull request                                       | `p`                             | has                                                                         |
| Search the branch                                           | `/`                             | has: the files the branch changes; a match opens its file at the line       |
| Diff cursor, first and last line, next change, next comment | `j` `k` `g` `G` `}` `{` `n` `N` | has, after `Tab`                                                            |
| Select, select the change, grow, comment, send              | `v` `V` `shift+↓↑` `c` `ctrl+s` | has                                                                         |
| Grow from the other end, half page                          | `o` `ctrl+d` `ctrl+u`           | missing                                                                     |
| Wrap, more or less context, whole file, open a fold         | `w` `+` `-` `F` `l`             | has; a fold also opens from its buttons                                     |
| Scope above the diff                                        | `S`                             | has, from `patch show`'s `enclosedBy`                                       |
| Pan sideways                                                | `>` `<`                         | N/A: the browser scrolls                                                    |
| Key sheet, preferences, back                                | `?` `,` `Esc`                   | has, as one settings sheet; no key bar                                      |
| Open the line in an editor                                  | `e`                             | has, as an editor link                                                      |
| Copy                                                        | `y`                             | N/A: the browser copies                                                     |
| Command palette, bug report, reload, quit                   | `ctrl+p` `ctrl+b` `r` `q`       | N/A                                                                         |
| Redraw when anything changes                                |                                 | has: pushed through `adiff serve`                                           |

On a phone (767px wide or less) the review shows one screen at a time: the file list, the diff or
the review panel (`data-phone-view`, from `focus` and `isPanelOpen`), each filling the pane, with a
back button in its own header, which comes in with its screen. Every control a finger taps is at
least 44px each way. The sheet and the floating bar keep clear of a landscape phone's notch, each
side by its own safe-area inset. The new-version notice sits above the bar and can be dismissed.
Opening a file from the list, search or the panel shows the diff,
and a search match closes the sheet and centres its line. Back on the file list, the list scrolls
to the file that was open, clear of the floating bar, since a phone does not mark the selected row
(`isShown` in `useRowWindow` and `useKeepInView`: a hidden list is laid out at another size, so
the open file is kept in view once the list shows). "Next unreviewed" opens the first file not
reviewed, counting from the selected one, so a fresh review starts at its first file and the open
file is offered when it is the last one left. The ⋯ sheet offers Reviewed only over an open file. A
floating bar (Files and Review tabs and Search; on the diff, the previous and next file, Reviewed
and Comment) stands in for the keys, and "⋯" opens a sheet with every key's action as a button,
plus starting or taking over an agent and the theme; both run the key through the same code
(`press` from `useReviewKeys`), so they never differ from the keyboard. The bar hides while the
reader scrolls a list down (only scrolls that follow a touch or the wheel count), and while a sheet
or the comment box is open. A new comment's box floats just above the keyboard (`PhoneComment`,
placed from the visual viewport), and the picked lines are scrolled into the gap above it whenever
the keyboard or the card changes height; the diff gets room under its last line as tall as the card
and the keyboard, so the end of a file can rise above them (`usePickedAboveCard`). On a phone Return
breaks a line and the send button sends; a wide screen sends on Enter. A tap on a line number
selects the line, a tap on another grows the selection, a tap on the one selected line clears it,
and Comment writes on it. A line that settled threads sit on is
picked the same way; the `✓` before its number opens them as a sheet. A tap past a fold, a gap between hunks or another layer's folded lines
selects the tapped line alone, and a toast says to open the folded lines first, so a selection
never takes in lines the reader has not seen (`tap-rows.ts`). What adiff turns down (a comment, a
reply, sending the held notes) shows as a toast that stays until dismissed, on whichever screen is
open (`usePhoneFailures`); a wide screen says it over the diff. A quick sideways swipe on the diff moves
to the next or previous file when the code is already scrolled to that edge (or wrapped); swipes
from the screen's edge are left to Safari. In the home-screen app, which has no Safari around it,
a swipe from the left edge goes back a screen as iOS apps do (`use-edge-back.ts`): the screen
follows the finger over the one it goes back to, and goes back past a third of the width or on a
flick. Each step on a phone is a history entry (`use-phone-steps.ts`): a file opened, the Files
and Review tabs, and each sheet the review state opens (`dialog`). Browser back and forward,
Android's back gesture and Safari's edge swipe walk those steps: back closes the sheet, or returns
from the diff to the screen it was opened from, and forward opens it again. Every entry keeps the
review's link and the router's own fields, and names its screen and sheet (`adiffStep`), so a
reload keeps walking them. The header's back button and the home-screen edge swipe go back through
history too, to the screen history holds behind, and the button names it ("Back to the review").
A sheet's entry gives way to where the sheet led, so back never reopens a sheet that was used, and
back with nothing behind takes the entry's place, so the next back leaves the review. The screen
pushes in from the right on a step forward and slides in from the left on a step back
(`data-phone-step`); it stays still on the first draw and when the browser drew the move
(`hasUAVisualTransition`). A wider window adds no entries. The thread sheet and the settled threads'
sheet keep their own state and are not steps. Tapping a screen's title scrolls it to the top, as the status bar does for a page. Marking a
file, a swipe to another file and going back tick the haptic engine (`tapHaptic`: Safari has no
vibration API, but a tapped `<input type=checkbox switch>` ticks). Taps have no grey flash or
double-tap delay, controls give no callout or selection on a long press, the page never bounces
behind the review's own scrolling, and a text box is at least 16px so Safari does not zoom into it. A tap on a name shows its type, as Safari sends a tap
as a mouse move first. A review opened on a phone for the first time wraps its lines. Wrapped rows take the diff's width
(`diff-wrapped`): the code column is what the gutter leaves and a word longer than the line breaks
anywhere, so nothing scrolls sideways and a swipe always changes file; unwrapped rows are as wide as
their widest line. Turning wrap on or off keeps the line at the top in place, not the diff cursor. The ⋯ sheet's Diff group ends in a slider
for the code's size, 10 to 20px (14 by default), shared with Appearance.
It sets `--code-size` on the page, which the diff and its pinned scope read
(`code-size`), and keeps the line at the top of the diff where it was.

The server functions' CSRF check matches the page's origin against the request's `Host`, not its
URL: a local proxy may start the server on 127.0.0.1, and a phone that opens it by LAN address
(`pnpm dev --host 0.0.0.0`) sends no `Sec-Fetch-Site` over plain http.

Hovering a name in the diff shows its type, as an editor does: after 250 ms on an
identifier in a TypeScript or JavaScript file (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`,
`.cjs`), on an added or unchanged line, a card under it shows TypeScript's quick info (the
declaration, type or signature, syntax-coloured), its JSDoc (prose, then each tag as a row: the server sends
`documentation` and `tags` apart), and where the name is defined as `path:line`, a file in
`node_modules` named by its package. A name imported from another file shows the declaration it points to, not the
import. When the definition is a file in the review, the location is a button: it opens that file,
widens the context to the whole file if the line is folded away (opening it in place when another
layer's fold hides it), and puts the diff cursor on the line. Otherwise the location is plain text. Removed lines, other languages, strings and comments
show no card, and nothing shows while the answer is on its way or when there is none.

How it works: the page asks `loadTypeHover` (`place`, `branch`, `path`, `line`, `column`, and
`blob`, the version on screen) only on hover, and cancels the request when the pointer leaves. A
layer of a stack shows a file as that layer left it, whose lines are not the worktree's: when `blob`
is not the file on disk, the server copies that blob out of git (`shown-version.server.ts`) and has
tsserver read the file from the copy, and from disk again for the next hover that shows the
worktree's version, one question at a time, so line 301 of a layer is never answered from line 301
of the worktree. The server finds the worktree the
branch is checked out in, the same files `adiff patch show` reads, and needs a `tsconfig*.json` or
`jsconfig*.json` between the file and the worktree root. It asks a `tsserver` child process, from
the worktree's own `node_modules/typescript` when there is one, else the page's own. tsserver picks the
project the way an editor does, following a solution-style `tsconfig.json` to the referenced config
that holds the file. One tsserver runs per worktree and holds every project it has opened; it stops
after 10 minutes without a hover, which frees its memory (about 1 GB for a large frontend). It
only reads: no automatic type acquisition, no emit, no logs. Answers are kept per worktree, branch
head, file mtime or shown blob, line and column. Each hover waits at most 5 seconds; an answer that comes later
is still kept, so the next hover on that name is instant. The first hover on a large repo starts
TypeScript, which can take 20 seconds, and shows nothing until it is ready. Any failure (no
worktree, no config, no TypeScript, a crash) shows no card and logs nothing.

A GitHub pull request link in a comment's Markdown (`https://github.com/<owner>/<repo>/pull/<n>`, also
with `/files`, `/commits`, a query or an `#anchor`) shows the pull request's state before its text,
as GitHub's own links do: a merged, open, draft or closed icon, with a tooltip naming the state and,
for an open or draft one, the review decision ("Open · approved"). A link whose text is only the
number (`[#2882](…)`) or the bare URL shows the title then the number in `subtle`; any other text
gets the number after it unless it already names it. The comment never waits for this: once it is
drawn, the page sends every pull request link it shows in one `loadPullStates` request. The server
runs `gh pr view <n> --repo <owner>/<repo> --json state,isDraft,reviewDecision,title,number`
(`GH_BIN`, default `gh`) at most 4 at a time, shares a call already running, and keeps each answer
for 60 seconds; the page keeps them as long. A link `gh` cannot read (no auth, unknown pull request)
renders as a plain link. Every other link renders as before. An open, non-draft pull request also carries a badge after its state icon: a green check when it is approved, a red changes-requested mark when changes were requested, and nothing while a review is still required.

The page has three starting themes, warm (the default), black and light, on `<html data-theme>` from
`src/lib/theme.ts`. The reviewer picks one in Settings › Appearance. The page and agents share
the theme through `adiff theme`. DESIGN.md has the tokens.

## Settings

`,` opens the settings and `?` the keys, both in one sheet (`review-settings.tsx`, the `wide`
dialog variant): a sidebar with a search and three sections, Review, Appearance and Keys, each
with a glyph of its own drawn for the page (`settings-glyphs.tsx`: a diff's mark, a half-filled
circle, a keyboard), under a
"Settings / Review" header with Restore defaults and Esc. Review lists the review's settings in
cards of rows (`src/lib/settings-catalog.ts`): Diff (wrap `w`, pin the scope `S`, quiet read blocks
`Q`, open on the change since review `r`), Layers (notes `I`, other layers' lines `O`) and Files (hide read files `f`, the editor a line
opens in). Each row has its title with its key as a faint chip, one line saying what it does, and a
switch or a select. Appearance holds the theme, as three cards each drawn in its theme's own tokens
(`data-theme` on the card), and a live sample diff. Each theme keeps its own colours. Interface and
code fonts and sizes, code line height, spacing and corner radius apply to all three. The font picker searches the families from `theme fonts` and previews each family.
The page caches the theme in `adiff-page-theme` for first paint. On first use the page imports
older browser choices only if the store has no theme. The review stream signals changes to
`theme.json` so an agent can change an open review. The settings sheet keeps the preset colours so the reviewer
can always read the controls. Keys lists every key in the groups the terminal uses,
and a key that flips a setting says whether it is on. The search finds settings and keys together:
a setting found keeps its working control, and Esc in the search clears it before it closes the
sheet. Restore defaults resets the open section. Appearance returns to Warm and clears the custom
colours of all three themes. Review keeps folded layer intros and resets wrap and hidden files. Wrap and hidden read files are the review's own state, kept per
branch as before; the rest are the viewer's preferences (`adiff-review-prefs`). On a phone the
sidebar is a row over the content, and the ⋯ sheet opens the sheet from Settings and Keys.

Who answers the review (the header's listener status) is read once as the review opens and after
each act on it (start, stop, save), then comes over the review's event stream: the server reads it
again when adiff's watch names `watch` (an agent looked for comments) or `state` (an agent took
one), and on a 2-second timer only while it turns with time (a look counts as listening for 5
seconds; a headless run may end), and sends it only when it differs from the last one sent. Git
runs synchronously and stops the whole server while it does, so the reads it needs are kept: the
repository's git folder for good (`getReviewKey`), and its worktree list for 5 seconds
(`getWorktree`), as a listening agent looks twice a second. "N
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
walking past its row with `j`/`k` leaves it closed, so titles can be skimmed. The diff reads the open
file in the rail's layer while that layer holds it, else in the first layer that does, else in the
branch's diff (`getShownLayer` in `review-layout.ts`), and a mark names that layer: the cursor may
rest on another layer's title, and a rewrite of the stack may move the file to another layer, and
a layer that does not hold the file has no rows of it to read. A read layer under the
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
A stack (PRD 017) reads each pull request as its author wrote it. A layer that `layers show` gives
`ref`, `parent`, `at` and `from` is ranged (`range` on the page's layer) and reads its own diff,
`patch show --layer <address> --context all`, not a slice of the branch's
(`src/lib/layer-rows.server.ts`, `src/hooks/use-layer-files.ts`). The rail lists every file adiff
names for it, in the branch's diff or not, with the counts of its `parts`. Opening the layer reads
its files once (`loadLayerFiles`), and each file's rows as it opens (`loadLayerFile`), the next one
prefetched as for the branch. The server keeps both by the range's two commits and the layer's
address, never by the head: a range's diff never changes, an order that moves a ref names other
commits, which read anew, and the sublayers of a ticket that carries the range (`sliced` on each)
share its commits while each reads only its own files of that diff. adiff tags their rows with the
sublayers whose spans hold them, so another part's rows fold as another layer's do, and a thread or
a held note shows only in the sublayer adiff names in its `layerAddress`. The rows no part names
come as one more sublayer of the ticket, `unclaimed`, which the page draws as it draws the `not in
any layer` layer. A file the stack writes in two pull requests of their own reads whole in each, as
that pull request changed it, so nothing in it folds. The Other layers switch hides in any stacked
layer, a part of a ranged ticket included. Over the file a bar
names the layer and its commits (`range-bar.tsx`: "Layer 1.2 Send the email 40de546..b60d23b", the
refs in its tooltip), and says when that layer's ref moved. The rail's notice says "Layer 2's ref
moved" from `moved`, ahead of the stale one, and "The stack stops short of the branch" from
`stackEnd`, each with Reorder. Files mode stays the branch's whole diff, exactly as without layers.
A chain (PRD 018) is a stack adiff works out again on every read, so its layers' `at` and
`from` change as the branches move; each layer keeps its `key`, its branch, and a thread belongs to
the layer whose `key` is its `layerKey` (else the one at its `layerAt`). A chain's `groups` head
each layer's files in the rail (`LayerFiles` in `review-layer-card.tsx`), in the order adiff gives.
A comment or a mark made in a ranged layer belongs to it (`src/lib/layer-threads.ts`). A new
comment is sent with `comment send --layer <address>`, its lines counted in the layer's diff. adiff
places every thread at the head, so the diff of a ranged layer draws only the threads written in it
(`layerAt` is the layer's `at`) and draws them at `layerLines`, the lines they were written on,
with their gutter marks there, in `layerFile` when a rewrite moved the file they were written on;
files mode draws them where adiff places them. A mark always names
the layer (`file review --layer`) with the blob on screen, the file at the layer's ref, and reads
only that layer's `read`, never a mark made in files mode. A file the layer's `partly` lists has
blocks the reviewer already read, maybe before a rebuild or under another path: its rail row says
"3 new" in place of its size, or "renamed" or "imports" when every change since the version read is
one of those (`getMechanicalKinds` in `src/lib/since-review.ts`), and only then does it open on the
change since rather than its full diff, and its rows on the `lines` adiff names draw quieter
(`withReadBlocks` in `src/lib/read-blocks.ts`, `data-read`): the whole row at lower opacity, full
again under the pointer, with its syntax colours and its wash, so a moved block still reads as
code. The file header's "Read blocks" switch, `Q`, or the phone's ⋯ sheet turn that off
(`isReadDimmed`, kept per viewer), and the diff then reads as a forge's would. On somebody else's pull request a note
written there is held with `draft add --layer`, and only that layer's gutter marks it, at the
`layerLines` `draft list` gives (`getLayerDrafts`). In the layers rail of a stack the header's "N of
M reviewed" draws `review progress`'s `stack`: M is its `total`, a file once per layer that changes
it, and N its read entries with marks on their way laid over them. Files mode counts the branch's
files.
On a phone, "All layers" in the map strip opens a sheet with every layer (dialog `layers`), a
ticket's parts set in under it. The sheet always shows the parts, so the ticket's row reads as open
and leaves the comment marks to them. A tap opens that layer in the list, and a part's ticket with
it. Every phone sheet closes with a swipe down (`attachSheetDrag` in `src/hooks/use-sheet-drag.ts`):
from its header, or from its list when the list is at its top. It follows the finger, stretches a little
when pulled up (from its header, or a list with nothing to scroll) and springs back, and closes past
a quarter of its height or on a flick; a shorter pull springs back. The swipe's listeners stay on
the sheet through every redraw, so an agent's edit mid-drag never leaves it stuck partway. Tab
past a dialog's last control goes back to its first in the same keypress (`attachTabWrap` in
`src/lib/tab-wrap.ts`), never to the page behind. Toasts sit above the phone's floating bar
(`toast-spot`), and move to the top of the screen while a sheet is open.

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
undecided remarks here. A row whose thread has unread messages shows adiff's `unread` as "N new".
Remarks, Waiting on you, Picked up and Answered rows show where the thread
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
where Next, filled once nothing is left to settle, moves on, as Settle does. The sheet's file name
takes the diff to the thread's line (near where it was, for a thread the branch moved past), and a
round Remove removes it. A wider screen has these as icons on the row, shown on hover and always
on a touch screen (`panel-actions`). On a phone the empty panel says to tap a line number, then
Comment, and the moved-past pile lists its unread threads and folds the read ones under "Read".
On a phone an open thread is one tap target (`phone-thread.tsx`): its state, the count and the
newest message cut to three lines, then "Reply…". A tap opens the whole thread as a sheet, with
Settle beside the reply box; "Reply…" opens it ready to type. Safari raises the keyboard only for a
focus inside the tap, so a hidden field in the card takes it first and the sheet's box takes it
over. Every phone sheet sits above the keyboard (`--kb`, set by the dialog's sheet itself), and
scrolls the box being typed in back into view when the keyboard makes it shorter. A thread's sheet
opens at its newest message, so a question and its answers are in view, and comes back to the end
when a message is added. A reply shows in the sheet's head at once as adiff will read it: picked up
when the agent took the thread before, else not picked up, and with no Settle.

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
file), under a bar with the facts and a "Since review / Full diff" switch (`since-bar.tsx`), which `r`
flips too. The choice is the viewer's (`sinceMode` in `adiff-review-prefs`): every changed file, in
this review and the next, opens on the one last picked, and Settings › Diff turns it as well. adiff names the layers whose lines changed (`layers` on the `since` entry), so
only those layers show the file as changed since review; in the rest it reads as reviewed and opens
on its diff, with no bar (`isChangedIn` in `src/lib/since-review.ts`). In the layers rail both views
show the open layer's part and fold the rest, from the `layers` adiff gives each row; in `patch
since` only rows with a new line carry them, so a line removed since review folds as in no layer.
Only rows with a new line take a comment
there, sent as `new:N`: its old lines are the reviewed version's, which adiff cannot place. A mark sends the blob of the version on screen (`file review --blob`), so a file
an agent writes to while it is read stays changed since review. Without a kept version the file
opens on the full diff.

In a stack the same holds per layer. A layer's `since` in `layers show` lists its files read before,
by a mark or by their blocks, maybe under another path or before a rebuild, each from the version
read; the page keeps them as `since` entries of that layer (`toLayerSince` in `src/lib/read-blocks.ts`)
and asks `patch since --layer <address>` for their rows. Each entry's `changes` counts the places
that only change imports, the names renamed one for one, and the rest; when every place is imports
or renames, the mark's tooltip and the bar say so ("Only imports and renames: invite → invitation"),
and marking the file reads it. Over such a file the since bar sits under the layer's range bar, with
its "Since review / Full diff" switch and `r`. A file the layer's `partly` also lists opens on its
full diff, where its read blocks draw quieter, since that is the diff its "N new" counts, until the
viewer picks a mode; the switch turns it to the change since the version read (`opensFull` in
`use-since-files.ts`).

## Comments while an agent works

An agent may change the branch while the reviewer writes, and the diff redraws under them. What is
typed is kept outside the comment box (`src/lib/draft-store.ts`, also in `sessionStorage`): per file
and lines for a new comment, per thread for a reply, per entry in the review panel, so a box drawn
again comes back with its text and the focus. Cancelling a new comment drops its text. Sending keeps
the text in the box and in the kept draft until adiff has the comment, so a send that fails leaves
it there to send again; the box stays open while it sends, its send button off. A reply's box
closes as its reply shows, since the card already holds the text, and opens again with the text
when adiff turns the reply down. Reword on a held
note starts from the note's text. The picked lines follow their rows by line (`new:12`, or `old:40`
for a row with no new line; `use-line-selection.ts`), so rows added above them never move the pick
or the comment it makes. A new comment sends the first and last picked rows (`comment send --from
--to`) and adiff picks the side and lines as the terminal does; it shows at the last picked row
until adiff's answer places it. A held draft is sent the same way (`draft add --from --to`).
On a phone the new comment is a card above the keyboard: a "Line 5" chip, the file, a round close
button, the text and a round send button (`look='phone'` on `CommentForm`). Closed, it slides away
over 220ms (`useLeaving`) and takes taps until it is gone, so the second tap of a double tap on
Send never picks a line under it. On a wide screen the box makes room and comes in, and leaves the
same way. A comment or an answer keeps its single line breaks when drawn (`remark-breaks`). A
comment box grows with its text through CSS `field-sizing: content`, and sets its own height only
in a browser without it: setting it by hand lays out the whole diff around the box on every key,
which made typing on a 1,000-line file lag on a slow machine.

## Pasting text

Every text box inserts pasted text itself, through `insertPastedText` in `src/lib/paste-text.ts`. Chrome 155 and 156 on macOS silently drop a paste of text another app has just written to the clipboard whenever anything in the browser watches the clipboard (Chromium bug 568453825, fixed in 157). Dictation apps such as Superwhisper hit it on most dictations. The paste event still carries the text, so the box takes it from there and inserts it with `insertText`, which keeps ⌘Z working. A new text box gets `onPaste={insertPastedText}`, as the comment form does.

## Commands

- `pnpm dev`: the page on http://localhost:4317.
- `pnpm build`, then `pnpm start`: the built page.
- `pnpm check`: typecheck, lint and format check.
