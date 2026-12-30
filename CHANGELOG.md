# Changelog

## 0.1.0-alpha.262

### Added

- **Review page** — on somebody else's pull request, start a comment with `@agent` to ask a private question.

### Fixed

- **Review page** — a draft you write for the author counts as read.

## 0.1.0-alpha.261

### Fixed

- **Page** — a new comment's box closes as the comment shows, instead of staying open beside it until adiff answers.

  <details><summary>What was wrong</summary>

  Enter showed the new comment at once, but its box stayed open with the text until `comment send`
  answered, so on a slow send the comment and its box showed together. The box now closes with the
  send, and opens again with the text when adiff turns the comment down.

  </details>

## 0.1.0-alpha.260

### Added

- **Upgrade** — `adiff upgrade` restarts running `adiff web` servers after a successful install. Refresh the same address to use the new page. Checking for updates or running an upgrade while the server is stopped leaves the server alone.

## 0.1.0-alpha.259

### Added

- **Page** — Search and preview all 65 Shiki themes in Settings → Appearance. Choose a separate theme for syntax, adjust the code weight and turn italics on or off for individual kinds of code. Agents can browse the same choices with `adiff theme list` or `theme_list` over MCP.

## 0.1.0-alpha.258

### Added

- **Page** — In Settings → Appearance, search installed fonts, preview each typeface and adjust sizes, line height, spacing, corners and colours. Your agent can read, change, save and restore the same theme through `adiff theme` or MCP. Open reviews update as you make changes.

## 0.1.0-alpha.257

### Fixed

- **Page** — a review no longer hangs on "Reading …" when six other review tabs are left in the background.

  <details><summary>What held it up</summary>

  Every review tab kept its live update stream open, and a browser allows only six connections to one host over plain HTTP. Six background tabs took all six, so a new tab's reads waited until one closed. A tab hidden for 10 seconds now closes its stream and opens it again when shown, reading the review anew.

  </details>

## 0.1.0-alpha.256

### Fixed

- **Page** — a review of a pull request opens files at once, because reading the pull request again with nothing new no longer sets off another read.

  <details><summary>What was wrong</summary>

  On a branch with a pull request, a file could sit on "Reading" for seconds while nobody was doing anything. Each read of the pull request's remarks rewrote the remarks and the progress even when neither had changed, the page took those writes as a change and read the pull request again, and file reads waited behind that loop.

  </details>

## 0.1.0-alpha.255

### Added

- **Layers** — a layer that holds sublayers can name one pull request's `ref`, and its sublayers then read that pull request in parts, each its own spans of the pull request's diff.

  <details><summary>What it is for</summary>

  A pull request of one commit read as one long diff, because two sublayers of a stack could not share a range: the second one read an empty diff. Now a ticket carries the range and each sublayer slices it by spans. Rows no sublayer names wait in a last "not in any layer" part of the ticket. A comment or a held note stays in the part it was written in, and moves to the part that holds its lines when the parts change. Marking a file read in one part leaves the rows another part holds unread.

  </details>

## 0.1.0-alpha.254

### Fixed

- **Page** — a reply's box closes as the reply shows, and opens again with its text when adiff turns the reply down.

  <details><summary>What was wrong</summary>

  The box stayed open, holding the text just sent, for the second or two adiff took to answer, under the reply already drawn above it.

  </details>

### Performance

- **Page** — typing in a comment box on a large file takes about half the time per key it did.

  <details><summary>What was slow</summary>

  Each key resized the box by hand, which made the browser lay out the whole diff around it twice. The box now grows with its text through CSS, so the diff is laid out again only when the box changes height. On a 1,047-line file with the CPU slowed 20 times, a key took 88ms instead of 168ms.

  </details>

- **Page** — reloading a review nothing changed in draws its outline at once, rather than after a second read of the whole branch.

  <details><summary>What was slow</summary>

  Every page load asked for a fresh outline, and the server read the whole branch again unless its last read had ended under 2 seconds before, even when nothing had moved. On a large branch that read took 5 to 17 seconds and held up the rest of the page's requests.

  </details>

## 0.1.0-alpha.253

### Fixed

- **Diff** — a comment stays on its line when the agent rewrites that line, such as a test given a new title.

  <details><summary>What was wrong</summary>

  A comment stayed on an edited line only when the edit changed a few characters. A longer edit, like
  a new test title, sent the comment to "The branch moved past these" and no line in the diff drew
  it. A small edit lost its comment the same way when the agent also changed the line above it.

  </details>

## 0.1.0-alpha.252

### Fixed

- **Layers** — a partly read file is no longer listed as changed since read from another file that happens to share one of its blocks, such as a closing `});`. A version read counts only when git's rename detection pairs it with the file.

## 0.1.0-alpha.251

### Fixed

- **Layers** — a comment written in a layer on a file a rebuilt stack moves to a new path stays on that file, on the lines it was written on, in `comment list`, the layer's thread counts, the terminal and the page, rather than being marked outdated.

## 0.1.0-alpha.250

### Fixed

- **Layers** — a file a rebuilt stack moves to a new path, with a name renamed in every block, is listed as changed since read from the version marked under its old path, as git's rename detection pairs the two, rather than as a new file.

## 0.1.0-alpha.249

### Fixed

- **Page** — hovering a name in a layer of a stack shows its type from the file as that layer shows it, rather than from whatever sits on the same line in the worktree.

  <details><summary>What was wrong</summary>

  The page asked TypeScript about the worktree's file at the hovered line. A lower layer of a stack shows an older version of the file, so the hover answered about another name on that line, or showed nothing.

  </details>

## 0.1.0-alpha.248

### Fixed

- **Page** — a partly read file whose only changes since it was read are renames or imports is labelled `renamed` or `imports` in the layers rail, as in the terminal, and opens on the change since read rather than its whole diff.

  <details><summary>What was wrong</summary>

  A stack rebuilt with one name changed throughout left every such file labelled "2 new" and opened it on its full layer diff, so a reviewer re-read code they had already read to find the renamed names.

  </details>

## 0.1.0-alpha.247

### Performance

- **Serve** — a review with many read marks or a long chain answers in a fraction of the time, since `adiff serve` keeps what git can never change and asks for a branch's commit again only after the branch moves.

## 0.1.0-alpha.246

### Fixed

- **Page** — with the layers rail on a layer that does not hold the open file, the diff shows that file in a layer that does, rather than waiting forever on "Reading …".

  <details><summary>What was wrong</summary>

  The diff read the open file in whichever layer the rail's cursor was on. A cursor resting on another layer's title, or a file a stack rewrite moved to another layer, asked that layer for rows it does not have, and nothing ever read them.

  </details>

## 0.1.0-alpha.245

### Fixed

- **Page** — the page names the standard `mobile-web-app-capable` tag beside Apple's, so the browser no longer warns that Apple's tag is deprecated.

## 0.1.0-alpha.244

### Added

- **Page** — the "Since review / Full diff" switch remembers your pick, so every changed file, in this review and the next, opens the way you last chose, and Settings › Diff turns it too.

## 0.1.0-alpha.243

### Added

- **Layers** — `layers set` takes a chain of branches over a base, and adiff reads the branches again on every read, so a stack merged up or rebuilt never goes stale, and the page redraws when any of the branches moves.

- **Layers** — a file read or a comment written in a stacked layer belongs to that layer's branch, so a rebuilt stack keeps every file read that did not change, and every comment and held draft in its layer.

  <details><summary>What was wrong</summary>

  Read marks and comments were kept by the commit a layer ended at. A stack rebuilt with new commits showed every file unread, and comments dropped out of their layers.

  </details>

- **Layers rail** — a chain's groups head each layer's files, such as specs first, in the terminal and on the page.

## 0.1.0-alpha.242

### Fixed

- **Page** — with wrap on, long lines wrap to the diff's width, on a phone and on a laptop.

  <details><summary>What was wrong</summary>

  Every line ran off the right edge whatever the wrap switch said, so a phone, which opens wrapped, showed prose and long strings one screen wide at a time.

  </details>

- **Page** — the phone's bar and sheets are frosted in Chrome and on Android, as in Safari.

  <details><summary>What was wrong</summary>

  Outside Safari the bar and sheets had no blur, so code read straight through them.

  </details>

- **Page** — an edit above the part of a file you are reading leaves the lines you are reading where they were.

  <details><summary>What was wrong</summary>

  An agent's edit near the top of a file moved the view down by the lines it added, most of all in Safari.

  </details>

- **Page** — code scrolled sideways under the line numbers no longer shows through thin seams between them on Android.

### Performance

- **Page** — scrolling a long file with its scope pinned runs at full frame rate, 1 or 2 long tasks where it had 34, on a 4×-slowed Pixel 7.

  <details><summary>What was wrong</summary>

  The pinned scope measured every row of the file each time the rows changed size, which kept happening as the page drew the rows further down, so scrolling stuttered.

  </details>

## 0.1.0-alpha.241

### Fixed

- **Page** — the page refuses an adiff older than 0.1.0-alpha.237 and names the one it found.

  <details><summary>What was wrong</summary>

  The page now sends a comment with its review's base and searches only the files a branch changes.
  An older adiff refuses both, so started with one, a comment on a review with its own base and every
  search failed with an error about an unknown option.

  </details>

## 0.1.0-alpha.240

### Fixed

- **Page** — on a phone, back closes the open sheet or returns from a file's diff to the list, and forward opens it again.

  <details><summary>What was wrong</summary>

  Opening a file, switching to the Review tab or opening a sheet added no history entry, so browser
  back, Android's back gesture and Safari's edge swipe left the review altogether.

  </details>

## 0.1.0-alpha.239

### Fixed

- **Page** — on a phone every control a finger taps is at least 44px each way, from the base chip and the file rows to the fold buttons, a reply's Cancel and Send, Reorder and Reload.

- **Page** — a file's counts leave out a side with no lines, so a deleted file reads −40, and a layer's intro counts both sides and says "1 file".

- **Page** — a long file name is cut in the middle, so `…alpha.227.md` and `…alpha.232.md` stay apart, and the phone's title always shows "48 of 88".

- **Page** — on an iPhone SE, or with larger text, the phone's diff bar shows Reviewed and Comment as icons, side by side.

- **Page** — the new-version notice sits above the phone's bar, under any open sheet, and has a button that dismisses it.

- **Page** — a branch with no changes says so and offers another base, a link with an empty path opens the start page, and a path that is missing or outside git says so in plain words with Try again.

- **Page** — the folder pinned over the file list names the folder of the first row under it, in the list's own colour and width.

- **Page** — on a phone the open file's row keeps its guide lines and reads like its neighbours, and the diff shows no key cursor.

- **Page** — the phone's header fades in with its screen as the screen slides.

- **Page** — in landscape the phone's sheet and bar keep clear of the notch on each side.

## 0.1.0-alpha.238

### Fixed

- **Page** — on a phone, Return in a comment or a reply breaks a line, and the send button sends it.

  <details><summary>What was wrong</summary>

  Return sent the comment, so a comment written on a phone could only be one line.

  </details>

- **Page** — a comment or a reply adiff turns down keeps its text in the box, and a phone shows the failure on whichever screen is open.

  <details><summary>What was wrong</summary>

  The box emptied before adiff answered, so a failed send lost what was typed. On a phone the failure showed only over the diff, so a failed reply or "Send 2" on the Review tab showed nothing.

  </details>

- **Page** — on a phone, the picked lines stay in view above the comment card while the keyboard is up, the last line of a file included.

  <details><summary>What was wrong</summary>

  The keyboard or the card covered the line being commented on, and near the end of a file nothing could scroll it back.

  </details>

- **Page** — on a phone, a settled thread's sheet sits above the keyboard while you reply in it.

- **Page** — a cancelled comment's text is dropped, and a draft comes back only on the lines it was written for.

  <details><summary>What was wrong</summary>

  Text from a cancelled comment came back in the box for any other line of the same file.

  </details>

- **Page** — Reword on a held note starts from the note's text.

- **Page** — a comment or an answer shows its single line breaks.

- **Page** — on a phone, a thread's sheet opens at its newest message, and your reply scrolls into view once sent.

  <details><summary>What was wrong</summary>

  The sheet opened at the oldest message, so a new question and its answer buttons started off screen.

  </details>

- **Page** — on a phone, a tap past folded lines selects the tapped line alone, and a toast says to open the fold first.

  <details><summary>What was wrong</summary>

  Tapping line 22, then a line under "Show all 62 lines", picked lines 22 to 92, most of which the reader never saw.

  </details>

- **Page** — on a phone, the comment card takes a second tap on Send while it closes, so that tap picks no line under it.

- **Page** — right after you reply, the thread reads as picked up and offers no Settle.

  <details><summary>What was wrong</summary>

  The sheet still said "Waiting on you" and offered Settle until adiff's answer came back.

  </details>

- **Page** — on a phone, the new-comment card slides away when it closes.

## 0.1.0-alpha.237

### Added

- **CLI** — `branch search --changed` answers only the matches in the files the branch changes.

### Fixed

- **Page** — a search match closes the search sheet and opens its file at the matched line.

  <details><summary>What was wrong</summary>

  The file opened at its top, and the search sheet stayed over it until ✕ closed it.

  </details>

- **Page** — search lists only the files the branch changes, so every match opens a file of the review.

  <details><summary>What was wrong</summary>

  Search listed files the branch never touched, and tapping one showed "No file selected".

  </details>

- **Page** — "Next unreviewed" on a phone counts from the selected file, so a fresh review starts at its first file and the last file left is still offered.

  <details><summary>What was wrong</summary>

  The link skipped the selected file: a fresh review opened its second file, and with only the open file left unreviewed the link was gone.

  </details>

- **Page** — a file opened again in the same visit opens where the reader left it.

  <details><summary>What was wrong</summary>

  Previous file, then Next file, opened the file at its top again.

  </details>

- **Page** — back on a phone's file list, the list scrolls to the file that was open.

  <details><summary>What was wrong</summary>

  After paging through files on the diff, the list stayed where it was, with the open file off screen.

  </details>

- **Page** — the phone's ⋯ sheet offers Reviewed only over an open file.

  <details><summary>What was wrong</summary>

  On the file list, ⋯ → Reviewed marked a file that was not on screen, then named a layer in a toast.

  </details>

## 0.1.0-alpha.236

### Added

- **Page** — each Review entry with unread messages shows an "N new" chip, and the empty Review tab says how to comment by touch on a phone.

### Fixed

- **Page** — on a phone the Review tab's thread sheet offers Go to line, as a tap on its file name, and a round Remove.

- **Page** — on a phone a tap on a settled line's number picks the line to comment on, and the `✓` beside it opens the settled threads.

  <details><summary>What was wrong</summary>

  The line number opened the settled threads, so a line with a settled thread could not be picked
  for a new comment.

  </details>

- **Page** — on a phone the settled threads' sheet has a grabber, a round close and 44px Reply and Reopen buttons, and a toast moves to the top while a sheet is open.

  <details><summary>What was wrong</summary>

  The "Settled / Undo" toast sat over the sheet's text.

  </details>

- **Page** — a sheet swiped down while the page redraws follows the finger and closes.

  <details><summary>What was wrong</summary>

  A redraw mid-drag, as when an agent edits the branch, left the sheet stuck partway down until it
  was closed with ✕.

  </details>

- **Page** — Tab past a sheet's last control goes back to its first, never to the page behind.

## 0.1.0-alpha.235

### Fixed

- **Comment delivery** — a comment sent on a review with its own base lands on the diff the reviewer reads.

  <details><summary>What was wrong</summary>

  On a page opened with a base, such as `&base=HEAD~13`, a comment on a file only that base brings
  into the diff failed with "The error lists the files this branch changed". `comment send` and
  `draft add` now take `--base`, and the page passes it. A failed write on the page now says why in
  a reviewer's words.

  </details>

- **CLI** — a base such as `HEAD~3` counts back from the branch under review, not from the repository's main checkout.

  <details><summary>What was wrong</summary>

  A review addressed by its repository read `HEAD~13` from whatever the main checkout had out, so the
  page listed 88 files where the branch's own last 13 commits changed 71.

  </details>

## 0.1.0-alpha.234

### Added

- **Page** — each section in the settings sheet's sidebar carries an icon: a diff mark for Review, a half-filled circle for Appearance, a keyboard for Keys.

## 0.1.0-alpha.233

### Added

- **Page** — `,` opens the review's settings, and `?` its keys, in one sheet with a search over both.

## 0.1.0-alpha.232

### Fixed

- **Page** — blocks already read in a stack keep their syntax colours, drawn at lower opacity, and a switch or `Q` turns that off so the diff reads as on GitHub.

  <details><summary>What was wrong</summary>

  A partly read file drew its read blocks grey with no syntax colours, even in the full diff, so code that moved, or the context around new lines, was hard to read.

  </details>

## 0.1.0-alpha.231

### Fixed

- **Marks** — a read mark written into a stack's store after adiff first read it, or on a section whose first commit deleted the file, reads that file after a rebuild.

  <details><summary>What was wrong</summary>

  adiff turned a stack's older marks into read lines only the first time it read them, so a mark a script wrote afterwards never counted, and a deleted file in a section of several commits read as unread because adiff looked for it one commit too late.

  </details>

## 0.1.0-alpha.230

### Fixed

- **Marks** — a file a stack deletes stays read once marked on the page, and stays read after the stack is rebuilt.

  <details><summary>What was wrong</summary>

  A deleted file marked read on the page never read as read, and had to be marked again after every rebuild, because its mark held git's zero blob, which adiff compared against no blob at all.

  </details>

- **Page** — a file read before in a stack shows the "Since review / Full diff" switch under the layer's bar, and a partly read one opens on its full diff.

  <details><summary>What was wrong</summary>

  In a stacked layer, a file read before opened on the change since the version read, with no switch to see the layer's own diff of it, because the layer's bar took the switch's place.

  </details>

### Performance

- **Layers** — reading a stack's marks takes 0.9 s, down from 2.9 s, and opening one of its layers 0.4 s, down from 3.0 s, on a stack of 21 pull requests and 215 files.

## 0.1.0-alpha.229

### Fixed

- **Marks** — a file read in a stack stays read after a rebuild that shows it as renamed from another file, or cuts its lines into other blocks.

  <details><summary>What was wrong</summary>

  A file read whole and unchanged by the rebuild came back fully unread when git paired it with a file the same layer removes, because the rename view cut its lines into blocks that matched none of the blocks read.

  </details>

## 0.1.0-alpha.228

### Added

- **Marks** — a file in a stack that was read before opens on what changed since that version, and says when the changes are only imports and renames.

## 0.1.0-alpha.227

### Added

- **Layers rail** — a file of a stack with some blocks already read says how many are new, and its diff draws the read blocks faint, in the terminal and on the page.

## 0.1.0-alpha.226

### Added

- **Marks** — a file read in a stack stays read after the stack is rebuilt, when its changed lines are ones already read, even in another folder or commit.

  <details><summary>What was wrong</summary>

  A read mark in a stack was kept per commit, path and file content. Rebuilding the stack rewrote every commit, so every mark lapsed, and a file moved to another folder lost its mark outright. Now a mark also keeps the text of each changed block it covered, and `layers show` lists a file with some blocks already read under `partly`, with how many are read. Marks made by an older adiff are carried over the first time the review is read.

  </details>

## 0.1.0-alpha.225

### Fixed

- **Page** — an open review notices when its branch or base moved, even if the live updates missed it, and redraws the diff.

  <details><summary>What was wrong</summary>

  After an agent rewrote a stack of branches, an open tab could keep showing the old diff, with the
  agent's new answer in its thread, until it was reloaded. The page now also notices when the base
  branch moves, checks the branch and base itself every 30 seconds and when the tab is shown again,
  and a file whose new lines have not loaded yet says "Reading the new version…" in its header.

  </details>

## 0.1.0-alpha.224

### Fixed

- **Review panel** — a comment written in a stack's sublayer sits in its usual section and opens on its line in that sublayer's diff, even when a later sublayer rewrote that line. `comment list` gives it that section too, so the page's panel places it there and its threads view counts it once answered.

  <details><summary>What was wrong</summary>

  The panel placed such a comment by the branch's head, where its line no longer exists, so it was
  listed under "The branch moved past these" and opened as a thread with no line. `comment list`
  gave it the same moved-past section, which the page's panel follows.

  </details>

- **Layers** — a sublayer's open count, and its file's count in the rail, include a comment written there on a line a later sublayer rewrote.

  <details><summary>What was wrong</summary>

  `layers show` counted the comment by where it sits at the head, so it was counted in no layer at all.

  </details>

- **Marks** — in the layers rail of a stack, the terminal's and the page's reviewed count count each file once per sublayer, as `review progress` counts the stack.

  <details><summary>What was wrong</summary>

  The page counted the branch's files while a file was marked read per sublayer, so a mark in a
  sublayer did not move the count, and the terminal showed no count at all.

  </details>

- **CLI** — `draft add` takes `--layer`, so a note held for the author in a stack's sublayer keeps that sublayer's lines, and the terminal and the page pass it.

  <details><summary>What was wrong</summary>

  A held note was read against the branch's diff, so in a sublayer it landed on the wrong lines or
  was refused. `draft send` now posts it where its lines sit at the head, and keeps it held, with
  `NoLineAtHead`, when a later sublayer rewrote them.

  </details>

## 0.1.0-alpha.223

### Added

- **Layers rail** — a stack reads in the terminal, each sublayer opening on its own diff with its commits named, while `s` still shows the branch's whole diff.

  <details><summary>What the terminal shows for a stack</summary>

  The rail lists each sublayer's own files and names its commits under its title, so a file two pull
  requests change sits under both and reads whole in each. The head of the rail says when a layer's
  ref moved, or when the stack stops before the branch's head. A comment written on a sublayer's diff
  is sent with that sublayer, shows on that sublayer's diff only, and `m` marks the file read in that
  sublayer only.

  </details>

- **Page** — a layer in a stack of pull requests opens on its own diff, with a bar naming its commits, and the layers rail says when a layer's ref moved or the stack stops short of the branch.

- **Page** — a comment or a mark made in a layer of a stack belongs to that layer, and its thread shows on the lines it was written on there.

- **Layers** — comment list gives a comment written in a layer of a stack its `layerLines`, the lines it was written on in that layer's own diff.

## 0.1.0-alpha.222

### Added

- **Layers** — a comment or a read mark made in one layer of a stack belongs to that pull request, and the agent takes the comment where its lines sit at the head, with the layer's address.

  <details><summary>What each command does in a stack</summary>

  `comment send --layer 1.2` counts its lines in that layer's own diff. `comment take` and
  `comment list` report the comment at the head with `layerAddress`, `layer`, `ticket` and
  `layerAt`, and `layers show` counts its thread in that layer. `file review --layer` marks the file
  at its version in that pull request, and a force-push that changes the file lapses the mark.
  `review progress` adds `stack`, one entry per file per layer.

  </details>

### Fixed

- **Layers** — a stack of branches is reviewed from its bottom, so files mode and the first pull request no longer start at the pull request under the top one.

## 0.1.0-alpha.221

### Added

- **Layers** — a layer may name a `ref` and a `parent`, and then reads its own diff between them, so a stack of pull requests is one layers document and `patch show --layer` answers each pull request's diff.

  <details><summary>What a stack checks</summary>

  `layers set` refuses a document where some layers carry a `ref` and others do not (`MixedLayers`),
  a layer whose `parent` is not the `ref` before it (`StackGap`), and a ref that does not resolve
  (`UnknownRef`), each naming the layer. `layers show` reports `stackEnd` when the last ref stops
  short of the branch head, and `stale` with `moved` once a ref points at another commit.

  </details>

## 0.1.0-alpha.220

### Fixed

- **Layers** — a layer holds the lines deleted inside the code it spans, and a span with `"side": "old"` claims removed lines by their old numbers.

  <details><summary>What was wrong</summary>

  A removed line was matched by its old line number against spans written in new line numbers, so a
  deletion showed up in whichever layer happened to own those numbers in the new file, and a layer
  claiming old lines also took another layer's added lines at the same numbers. `uncovered` now names
  each unclaimed removed line by its old line number with `"side": "old"`.

  </details>

## 0.1.0-alpha.219

### Performance

- **Page** — a review the page has not read yet opens in about 2.7s, down from about 5.4s, on a 137-file branch.

  <details><summary>What was slow</summary>

  Opening a review read the whole branch twice, one read after the other, and the page also ran git
  with everything else on hold every time a listening agent looked for comments.

  </details>

## 0.1.0-alpha.218

### Fixed

- **Page** — the page shows only the review a link opens, and `/` on its own says how to open one.

## 0.1.0-alpha.217

### Added

- **Page** — the Homebrew install carries the review page, so `adiff web` starts it with no npm install.

  <details><summary>What was wrong</summary>

  On an adiff installed with Homebrew, `adiff web` refused with `PageNotShipped` and sent you to
  install adiff a second time with npm.

  </details>

## 0.1.0-alpha.216

### Fixed

- **Page** — a long name from code, path or link in a layer's note, intro or title wraps inside its box, breaking after a dot or a slash first.

  <details><summary>What was wrong</summary>

  A layer lead such as `(InviteQueue.canResendAfterExpiry).` ran past the layers rail into the
  diff. The same happened to long layer and ticket titles, the code names in an intro or a file's
  note, and an answer's choices. The intro's text ran under its "Got it" column.

  </details>

- **Page** — on a phone, a long branch name ends in an ellipsis instead of pushing the header off the screen.

  <details><summary>What was wrong</summary>

  The branch name widened the file list's header past the screen, so the progress bar, "Next
  unreviewed" and the ⋯ button were out of reach.

  </details>

## 0.1.0-alpha.215

### Fixed

- **Page** — a code block in a comment or an answer scrolls sideways on its own, and the words around it wrap to the thread's width.

  <details><summary>What was wrong</summary>

  An answer with a long line of code was cut off at the thread's right edge with no way to scroll to
  the rest, and the paragraphs of the same message ran past that edge mid-word. A long link in a
  comment was cut off the same way in the review panel and on the phone's thread card.

  </details>

## 0.1.0-alpha.214

### Fixed

- **Page** — in the layers rail, more context only opens unchanged lines, and the whole file still folds the lines other layers explain.

  <details><summary>What was wrong</summary>

  On a file several layers share, pressing `+` four times, or `F`, reached the whole file, which then
  drew every other layer's changes as if they were the open layer's. The diff on screen became a
  different diff. The page now folds those lines at every context, as the terminal does, and the
  "Other layers" switch is still what shows them.

  </details>

## 0.1.0-alpha.213

### Fixed

- **Page** — a request the browser closes logs nothing, and a closed review stops watching the branch.

  <details><summary>What was wrong</summary>

  The log of `adiff web` filled with `Error: aborted` as unhandled 500s whenever the browser
  navigated or reloaded, and with `Invalid state: Controller is already closed` once a review's live
  updates had closed. The page kept polling and watching for every review closed since it started.

  </details>

- **Page** — a headless agent no longer waits on oh-my-zsh asking whether to update.

## 0.1.0-alpha.212

### Added

- **Layers** — a layer holds two or more sublayers, numbered 2.1 and 2.2, so one big ticket reads as several parts of pull-request size.

  <details><summary>What an agent and a client get</summary>

  In the document a layer carries `layers` where it carried `spans`. `layers set` and `layers show`
  list the sublayers in reading order, each with its `address`, and a `tickets` list with each
  ticket's files, lines and sublayers done. `file review --layer 2.2` marks a file in one sublayer,
  and `comment take` names the sublayer, its address and its ticket.

  </details>

- **Page** — the layers rail shows a ticket as one row with its parts under it, numbered 2.1 and 2.2, and marks a file read in the part it was read in.

  <details><summary>What a reviewer sees</summary>

  The map groups a ticket's parts, its header reads "Layer 2 of 4 · part 2 of 3", and the ticket's
  row counts its parts read ("1/3 parts"). The ticket's intro lists its parts, a part's intro names
  its ticket, and reading a part says "Layer 2.2 read · Next: 2.3 …", or "Layer 2 read" for the last.

  </details>

- **Layers rail** — a ticket is a row of its own with its parts numbered 2.1 and 2.2 under it, and the header, the folded runs and the read message name each part by its address.

  <details><summary>What a reviewer sees</summary>

  The ticket's row counts its files, its lines and how many parts are read, as `1/3 parts`, and
  takes the check once every part is read. The closing key folds a part, then its ticket. The header
  reads `layer 2 of 4 · part 2 of 3  3 of 7 in layer 2.2`, and marking the last file of a part reads
  `Layer 2.2 read · next 2.3 …`. The branch list counts a ticket as one layer.

  </details>

## 0.1.0-alpha.211

### Fixed

- **Page** — the page reads what is read again when the agent writes new layers, so a layer's read mark and the count of layers read follow the new order. The keys for switching the middle and for showing a thread in the diff now show in the hover tip the rest of the page uses.

## 0.1.0-alpha.210

### Added

- **Page** — `adiff web` starts the review page that ships with the npm install and prints its address, on port 4317 or the one `PORT` names.

## 0.1.0-alpha.209

### Added

- **Page** — the `adiff-web` skill installs with `--skill adiff-web` and teaches an agent to hand a review over in the browser.

- **Upgrade** — `adiff upgrade` names both skills, `adiff` and `adiff-web`, in the command that updates them.

## 0.1.0-alpha.208

### Added

- **CLI** — `adiff mcp` serves the agent's side of a review to an MCP client, with a tool for each command an agent runs and its answer as structured content.

  <details><summary>How to connect it</summary>

  `claude mcp add adiff -- adiff mcp`. The tools are the commands `describe` marks `agent`, such as
  `comment_take`, `comment_answer` and `layers_set`. No tool waits.

  </details>

- **Comment delivery** — `adiff mcp --push` hands each new comment to a Claude Code session as a channel event, so the agent keeps no wait in the background.

  <details><summary>What it needs</summary>

  Start Claude Code with `--dangerously-load-development-channels server:adiff`. The server listens in
  place of a `comment take --wait`: a wait that is running keeps listening, and a wait started later
  takes over from the server.

  </details>

- **CLI** — `adiff mcp` serves the skill that shipped with the installed adiff, which Claude Code lists as `/adiff:review`.

- **CLI** — `describe` marks each command an agent runs with `agent`.

## 0.1.0-alpha.207

### Breaking

- **CLI** — `layers set` reads its document from `--file`, and `--json` is refused on every command but `upgrade` and `layers set`.

  <details><summary>What to change</summary>

  Write `adiff layers set --file -` where you wrote `--json -`; the old spelling still works there.
  Every other command answered in JSON with or without `--json`, so drop it there. The refusal names
  the option to use.

  </details>

### Added

- **CLI** — a command run inside a worktree acts on that worktree's review, with no `--worktree` and from any folder inside it.

- **CLI** — a comment id can be given bare, as in `adiff comment doing c1`, and the first characters of an id name it when no other id starts the same way.

- **CLI** — `--fields ok` is accepted, and named alone it narrows the answer to `{"ok":true}`.

- **CLI** — a refused verb or option names the one that was meant, so `layers get` names `layers show` and `--comment` names `--id`, and the refusal lists the options the command takes.

- **CLI** — `describe` and help say who each command is for, with `audience` set to `reviewer`, `agent` or `anyone`.

### Fixed

- **CLI** — `comment doing` with no `--body` puts "Working on it" on the comment.

  <details><summary>What was wrong</summary>

  `comment doing <id>` was refused for want of `--id` and `--body`, and an agent that hid stderr never
  saw the refusal, so the reviewer saw no line at all.

  </details>

- **CLI** — a bare word a command has no use for is refused, where adiff used to drop it and carry on.

## 0.1.0-alpha.206

### Breaking

- **Comment delivery** — `comment take --wait` hands over only comments this review has not handed over before, and `--new` is retired.

  <details><summary>What to change</summary>

  A wait used to end at once on a comment the agent already held unless it was given `--new`. Every
  wait now wakes only for a new comment, a reply, or a comment the reviewer reopened or restored. Drop
  `--new` from the command line. Beside `--wait` it still works and changes nothing, so a wait armed
  from an older skill keeps listening; on a take with no `--wait` it is refused with exit 2. A take
  with no `--wait` still collects every comment owed an answer.

  </details>

### Added

- **Comment delivery** — one `comment take --wait` listens per worktree, and starting a second one ends the first with `"replaced": true` and no comments.

  <details><summary>What this changes for an agent</summary>

  An agent that lost track of a background wait armed another, and both woke on the same comment. The
  newer wait now takes over. The older one exits 0 with an empty `comments` array and
  `"replaced": true`, so its owner knows to leave it ended. A take with no `--wait` leaves the
  listening wait running.

  </details>

## 0.1.0-alpha.205

### Added

- **Reading order** — `layers show` reports the layers stale and names each span as `outdated` once the code under it changes, even before a commit.

  <details><summary>What was wrong</summary>

  A reading order went stale only when the commit moved. An agent that edited a file after writing its layers, without committing, was told the layers were current while their spans pointed at other code.

  </details>

- **Reading order** — `layers set` names each TypeScript or TSX function, method or function-valued constant whose changed lines two layers share, under `split`, with its lines and those layers.

  <details><summary>What was wrong</summary>

  Spans counted on one version of a file and set on another covered every line, so coverage came back complete while a function was read half in one layer and half in another.

  </details>

## 0.1.0-alpha.204

### Fixed

- **Agent commands** — `--body -` reads the text from stdin, as `layers set --json -` already does, so an answer piped in from a heredoc reaches the reviewer whole. Blank text on stdin is refused.

  <details><summary>What was wrong</summary>

  An agent that answered with `--body -` and the text on stdin stored a lone `-` as its answer, which the reviewer saw as an empty reply, and the text it meant to send was lost. Every command that takes `--body` now reads stdin for `-`: comment send, reply, answer and doing, draft add and edit, remark accept and reply.

  </details>

- **Marks** — a layer marked read stays read when the agent changes the file only in another layer's lines, and marking that layer again unmarks it.

  <details><summary>What was wrong</summary>

  A file two layers share was read one layer at a time. When the agent changed the file in one layer's lines, every layer of the file went back to unread, so a layer with nothing new in it asked to be read again and its Since review view had nothing to show. A file marked read whole already kept its untouched layers. And on a layer kept read that way, pressing mark recorded a new mark instead of taking the layer back out.

  </details>

## 0.1.0-alpha.203

### Added

- **CLI** — `patch show` tags each changed row with `quietIn`, the layers that keep it in place, quiet, rather than fold it.

## 0.1.0-alpha.202

### Breaking

- **Homebrew** — the formula installs on Apple silicon only, and an Intel Mac installs adiff with npm.

  <details><summary>Why</summary>

  Releases no longer build a binary for Intel Macs. Apple stopped selling them in 2023, and the
  Intel build was the slowest job on every pull request and every release. `brew upgrade` on an Intel
  Mac now says the formula needs Apple silicon; `npm i -g @eliya-oss/agent-diff@alpha` still works
  there.

  </details>

### Fixed

- **Diff** — a layer keeps a short run another layer claims in place, in faint ink, and folds only runs of 8 lines or more.

  <details><summary>What was wrong</summary>

  Every line another layer claimed folded into its own "changed lines · layer N explains them" line,
  even one line in the middle of a statement. A new file split between four layers showed a fold
  every few lines, and a three-line `import { … } from` read as one line, a fold, and two lines.

  </details>

## 0.1.0-alpha.201

### Added

- **CLI** — `comment list` counts the comments waiting on your answer and the ones holding an answer you have not read.

### Fixed

- **File tree** — a comment the branch moved past no longer marks its file or its layer part, since no line in the diff draws it.

  <details><summary>What was wrong</summary>

  A file whose only open comment was on code the branch had since rewritten still showed that comment's mark in the file tree and in the layers rail. Opening the file showed no comment anywhere, because a comment the branch moved past is read in the review panel.

  </details>

- **Reading order** — asking for a reading order while an earlier request is still open adds to that request instead of filing a second one.

  <details><summary>What was wrong</summary>

  Each press of `L`, and each `layers ask`, filed a new comment about the branch, so the review panel listed the same request several times.

  </details>

## 0.1.0-alpha.200

### Added

- **Diff** — a settled thread takes no row in the diff; its line keeps the ✓ mark, the header counts the file's settled threads, and `l` on the line opens them.

  <details><summary>What it replaces</summary>

  Each settled thread used to fold to its own row, so four threads settled on one line put four rows between a function's name and its parameters. An open thread that shares its line with settled ones now says how many sit beside it, and taking a settled thread back is `l` to open it, then `d` on it.

  </details>

- **CLI** — `comment list` answers `lines`, the mark and the open and settled counts of every line a thread is drawn on, and gives each file in `files` its `settled` count, listing a file whose threads are all settled with the settled mark.

## 0.1.0-alpha.199

### Fixed

- **CLI** — a change `adiff serve` reports names the file adiff wrote, not `other`, so an agent looking for comments no longer makes a second client re-read the drafts and remarks twice a second.

  <details><summary>What was wrong</summary>

  adiff writes each file of a review to a temporary name first and then moves it into place. The watch named that temporary file `other`, so every write, including the agent's half-second look for comments, also read as a change to something unknown.

  </details>

## 0.1.0-alpha.198

### Added

- **CLI** — `comment list` gives every comment its mark (`stand`), its review panel `section`, `movedPast`, `about` for a request about the whole branch, `settleable` and the `layers` it is read in, and each file its loudest open mark.

- **Layers** — `layers show` gives every layer its open comments and loudest mark, and a `parts` list with each file's own added and removed lines, read mark and open comments in that layer.

- **CLI** — `patch show` lists files in the terminal's tree order as `order`, and tags each row a layer holds with that layer.

- **CLI** — `review progress` names the layers whose lines changed since a file was marked reviewed.

- **CLI** — `file review` answers with the layers as they stand after the mark.

- **CLI** — `comment send --from new:12 --to old:14` and `draft add` with the same options file a comment on the rows a reader picked, choosing the side as the terminal does.

- **CLI** — `patch since` tags each row with the layer that holds it, as `patch show` does.

- **CLI** — a review `adiff serve` watches names what changed (`comments`, `state`, `layers`, `watch`), so a second client re-reads only that instead of the whole review on every change, and never on an agent's half-second look for comments.

### Fixed

- **Layers rail** — a file marked reviewed stays read in every layer whose lines did not change since, so a change in one layer's lines asks for a re-read only there.

## 0.1.0-alpha.197

### Added

- **Layers** — `layers show` and `layers set` give every layer `added` and `removed`, the changed lines inside its own spans.

- **Layers rail** — a folded layer's count line carries the lines it adds and removes, next to how many of its files are read.

- **Layers** — `layers show` says which layer is `done` and which one is the `unclaimed` layer of lines no layer claims.

## 0.1.0-alpha.196

### Added

- **CLI** — `comment take --new` hands over only comments the review has not handed over before, so a `--wait` ends on a new comment, a reply, or a thread reopened or restored rather than on one the agent is already working on.

  <details><summary>What was wrong</summary>

  A wait returned at once whenever any comment was still owed an answer, so an agent listening in the background was woken again and again by the comment it was already working on.

  </details>

## 0.1.0-alpha.195

### Fixed

- **Comment delivery** — a comment whose lines were changed or deleted stays where the change is and is marked outdated, instead of landing on a look-alike line elsewhere in the file.

  <details><summary>What was wrong</summary>

  A comment on two lines that a later commit deleted showed up on a near-identical line in another
  method of the same file, as if it were about that code. Comments now follow their lines through
  git's diff from the version they were written on, and `comment list` reports `outdated: true` with
  the original snippet when the commented lines changed.

  </details>

## 0.1.0-alpha.194

### Fixed

- **Store** — marking several files at the same moment never fails on a half-written review state.

  <details><summary>What was wrong</summary>

  adiff wrote the review's state over the old file in place, and marking a file read that state
  before taking the lock. A mark that read it mid-write saw half a file and exited with an error.
  Each write now goes to a file beside it and is renamed into place, so a reader sees the old
  state or the new one, never a mix.

  </details>

- **Marks** — a file marked reviewed stays reviewed when git starts printing longer hashes.

  <details><summary>What was wrong</summary>

  git lengthens its short hashes as a repository grows, so the same content printed as `defbbd93c`
  one month prints as `defbbd93c6` the next. adiff compared the hash a mark was made under with the
  one it reads now as plain text, so every older mark lapsed: `review progress` listed the file as
  changed since review with no line changed. Two hashes now count as the same file when one starts
  with the other, and a new mark records the full hash.

  </details>

## 0.1.0-alpha.193

### Added

- **CLI** — `review progress` names, for each file changed since it was marked reviewed, when it was marked and how many lines changed since, and `patch since` prints that file's diff from the marked version.

- **CLI** — `file review --blob` marks the version of a file a client drew, and each file in `patch show` carries its `blob`.

## 0.1.0-alpha.192

### Added

- **Comment delivery** — `adiff comment doing` records one line of what the agent is doing on a comment it took, and `comment list` reports it as `doing` until an answer, a settle or a remove clears it.

  <details><summary>Why</summary>

  Between taking a comment and answering it, a comment the agent was ten minutes into looked the same as one it had dropped.

  </details>

- **Comment delivery** — `adiff comment answer --choice`, given two to four times, offers the reviewer answers to a question, and `comment list` carries them on that turn as `choices`.

- **CLI** — `adiff review progress` names the files marked reviewed whose content changed since, as `changed`.

  <details><summary>Why</summary>

  A lapsed mark used to drop silently out of the count, so a file read before the agent rewrote it looked like one never read at all. The mark already held the blob it was made at, so a mark written by an older adiff reports the same way.

  </details>

- **CLI** — in a Harbor terminal, `adiff review pane` opens the review as a child terminal under the agent's.

### Fixed

- **Marks** — marking a file after its directory was switched to another branch records nothing, and the footer names the branch the directory is on now.

  <details><summary>What was wrong</summary>

  Review state is filed under the branch the directory is on. Checking out another branch there
  mid-review sent every new mark to that branch and showed its marks in the file list, so a review
  with twenty-eight files ticked suddenly showed four.

  </details>

## 0.1.0-alpha.191

### Performance

- **Layers** — layers show on a branch of 3,185 changed files takes 1.0s, down from 3.3s.

  <details><summary>What was slow</summary>

  Working out which changed lines a layer covers looked through every span of every layer for each
  line, so a branch with thousands of files spent most of the command there. The answer is the same,
  byte for byte.

  </details>

## 0.1.0-alpha.190

### Added

- **CLI** — `patch show` names the scope each line of a file sits in, so a second client pins the same class, function and block above the diff that the terminal pins.

## 0.1.0-alpha.189

### Performance

- **CLI** — `adiff serve` answers a repeated question in half the time, by remembering for a moment what git already said.

  <details><summary>Measured</summary>

  On a 20-file branch, through one `adiff serve`: `comment list` 214ms to 104ms, `review progress` 216ms to 102ms, the four calls a review page makes at once 300ms to 147ms, and one whole file 240ms to 117ms. The first read of a branch, while nothing is remembered yet, fell from 1112ms to 627ms, because the default branch is now found by checking every candidate at once. Heads are never remembered, so a commit or a new branch shows on the next request.

  </details>

## 0.1.0-alpha.188

### Added

- **CLI** — `adiff serve` answers command after command over one pipe, and tells a client the moment a review it watches changes.

  <details><summary>What it is for</summary>

  A program that asks adiff often, such as a review page in the browser, keeps one adiff running instead of starting one per question, and redraws when a comment, an answer or a reviewed mark changes instead of asking every few seconds. On a 19-file branch, `comment list` took 546ms as a fresh process and 205ms through `serve`; a watched review reported a comment filed by another process before that process had exited.

  </details>

### Performance

- **Marks** — an open review shows a file marked reviewed from another program without a reload.

## 0.1.0-alpha.187

### Added

- **CLI** — `pull show`, `base list`, `branch search`, `layers ask`, `comment read` and `comment resolve --read` give every review verb the terminal has a command of its own.

  <details><summary>What each one does</summary>

  `pull show` names the pull request behind a branch, its address and whether somebody else opened it. `base list` offers the refs `b` offers. `branch search` is the terminal's `/`. `layers ask` files the request `L` files. `comment read` marks a thread's answers read, and `comment resolve --read` settles every answer already read, as `D` does.

  </details>

- **Layers** — `layers show` names the files already read in each layer, and `file review --layer <n>` marks a file two layers share read in one of them, as `m` does on the rail.

- **Comment delivery** — each comment `adiff comment list` reports says whether the agent has taken it, so another program can draw ◎ and ○ as the terminal does.

### Fixed

- **Diff** — a `.css` file is drawn in colour in the standalone binary that Homebrew installs, not only in the npm package.

  <details><summary>What was wrong</summary>

  The CSS grammar was read from a folder beside the npm bundle. The standalone binary has no such folder, so a Homebrew install still drew every stylesheet as plain text.

  </details>

## 0.1.0-alpha.186

### Added

- **CLI** — `adiff comment list` takes `--base`, and each comment it lists carries the time it was sent.

## 0.1.0-alpha.185

### Fixed

- **Diff** — a `.css` file is drawn in colour, with a property and its value in two colours.

  <details><summary>What was wrong</summary>

  The terminal library knows a `.css` file is CSS but carries no grammar for it, so every stylesheet read as plain text beside the coloured component that used it.

  </details>

## 0.1.0-alpha.184

### Added

- **CLI** — `adiff patch show` answers a branch's diff as JSON, with line numbers on both sides, and with binary and generated files listed and flagged.

  <details><summary>What it is for</summary>

  Another program on your machine, such as a review page in the browser, draws the same rows the terminal draws instead of diffing the files itself. `--file` narrows it to one file, and `--context all` answers whole files.

  </details>

- **Comment delivery** — an open review shows a comment filed from another program without a reload, and `adiff comment list` reports the code each comment was written against.

  <details><summary>What changed</summary>

  The terminal used to notice only the agent's answers. A comment sent with `adiff comment send` from elsewhere now draws in the open review as soon as it is filed.

  </details>

## 0.1.0-alpha.183

### Fixed

- **Compose box** — caps lock types capital letters in a comment, a report and a search.

  <details><summary>What was wrong</summary>

  With caps lock on, every box that takes typing wrote lowercase letters, in terminals that speak the kitty keyboard protocol.

  </details>

## 0.1.0-alpha.182

### Fixed

- **Diff** — an arrow pressed after a short scroll that leaves the cursor on screen keeps the view where the scroll left it.

  <details><summary>What was wrong</summary>

  The arrow moved the cursor one line and jumped the view back to where it was before the scroll, so the reader lost their place.

  </details>

## 0.1.0-alpha.181

### Added

- **Command palette** — every overlay is drawn the same way: a bold title with its count at the right edge, a `›` before the query, one empty row between title, query, list and keys, the keys that work inside the box, and no line at the left edge.

  <details><summary>What was wrong</summary>

  Each overlay had its own spacing, its own title colour and its own row lead. The title and the
  placeholder shared one faint colour on adjacent rows, the settings indented their titles two columns
  past the palette's, and the keys that worked sat in the footer under the scrim, dimmed by the very
  box they described.

  </details>

- **Preferences** — the preferences are a sheet along the bottom of the terminal, one row per preference with `on` or `off` in a value column, and what the highlighted one does said once under the list.

  <details><summary>What was wrong</summary>

  The preferences opened as a box over the middle of the diff, two rows per preference, so toggling
  one meant looking past the box to see the diff it changed.

  </details>

- **Command palette** — commands are grouped under their category's headline, and the cursor row is painted across the whole box.

- **Preferences** — the editor a line opens in is the last row of the preferences sheet, and return on it offers the editors on the machine.

### Fixed

- **Command palette** — return runs the command under the cursor; it used to run the first match, because the return key reached the filter box first and reset the cursor.

- **Preferences** — escape closes the sheet after a visit to the editor picker; it used to bounce back to the sheet forever.

- **Search** — an empty search is one faint row saying where the matches will list, instead of a nine-row void.

## 0.1.0-alpha.180

### Added

- **Review** — on a pull request somebody else opened, `c` holds a note for the author and `i` asks your agent, `C` lists every held note with its code and its text before anything goes, and `ctrl+s` there sends the lot to the pull request as one review.

  <details><summary>What was wrong</summary>

  A comment on a stranger's pull request went into an inbox no agent was reading, and the review had
  to be retyped in a browser, one comment at a time, with the anchors adiff already knew lost on the
  way.

  </details>

## 0.1.0-alpha.179

### Added

- **Diff** — a line that only changed its indentation is shown once, as unchanged, so a block wrapped in a new function is two added lines and not a rewrite of every line inside it.

  <details><summary>What was wrong</summary>

  Wrapping twenty-five lines in `startTransition(() => { … })` drew twenty-five removed lines and
  twenty-seven added ones, and the reviewer had to read both blocks to find the two that mattered.

  </details>

## 0.1.0-alpha.178

### Added

- **Diff** — a removed line and an added line that differ only in their indentation are washed dimmer than a change, so a block wrapped in a new function reads as one wrapper and not as a rewrite of every line inside it.

## 0.1.0-alpha.177

### Added

- **Review** — `]` on the last file comes around to the first, `[` on the first to the last, and `j`/`k` in the file list do the same.

  <details><summary>What was wrong</summary>

  The walk stopped at either end, so getting from the last file back to the first meant pressing `[`
  once per file. The footer says `around to the first file` when the walk wraps.

  </details>

## 0.1.0-alpha.176

### Fixed

- **Diff pane** — a comment held until the review is sent shows under its line, marked waiting to be sent.

  <details><summary>What was wrong</summary>

  With holding on, a written comment reached only the review panel. The diff showed nothing under the
  line, so a line you had commented on looked like one you had not.

  </details>

## 0.1.0-alpha.175

### Fixed

- **Agent skill** — the agent edits and answers by id, and commits when the work forms a unit rather than once per comment.

  <details><summary>What was wrong</summary>

  The skill said the next commit is the reply and that a question is answered in the commit message.
  Agents took it literally, so a review ended in a pile of one-comment commits, and answers written
  into commit messages never reached the reviewer's screen.

  </details>

## 0.1.0-alpha.174

### Fixed

- **Review panel** — opening a comment the branch moved past shows the whole thread, with the code it was written on.

  <details><summary>What was wrong</summary>

  When another line had taken the number the comment was written at, opening it jumped to that line,
  where no comment was drawn, and the agent's answer was nowhere to read.

  </details>

- **Settling box** — marking a file that still holds open threads lists them, and says which one is not in the diff.

  <details><summary>What was wrong</summary>

  The box counted two threads while the diff showed one, and gave no way to tell where the other was.

  </details>

## 0.1.0-alpha.173

### Added

- **Review panel** — `d` takes a settled thread back, so a point settled too early can be reopened.

  <details><summary>What it does</summary>

  Pressing `d` on a settled thread unsettles it: the thread opens where it stands, the footer names
  the key as "unsettle" while the cursor is on one, its answers are marked unread again, and the agent
  is owed an answer again if it never gave one. The panel cursor stays on a thread that has been
  taken back, while settling still brings the next thread to it.
  `adiff comment reopen --repo . --branch <branch> --id <id>` does the same from the command line, and
  is refused on a thread that is not settled.

  </details>

## 0.1.0-alpha.172

### Added

- **Diff** — a comment is written in the diff, under the line it is about, instead of in a box over it.

  <details><summary>What moved</summary>

  The draft opens under the last line of the selection and the code below it moves down, the way a
  thread already sits under its line; a reply opens under the thread it answers. The quoted snippet is
  gone, because the code is on the screen above. `ctrl+s` sends and `escape` cancels, as before. On a
  pane too short to hold the draft, and where the diff cannot show the line, the draft opens over the
  diff as it did before.

  </details>

## 0.1.0-alpha.171

### Added

- **Comment delivery** — a comment on code a layer explains tells the agent which layer it will have to rewrite.

  <details><summary>Why the agent is told</summary>

  The work a comment asks for moves the code its layer describes, so the layers go stale as soon as
  the agent acts. `comment take` now carries `layer`, the title of the layer whose spans cover the
  comment's lines, read from the reading order as it stands when the comment is handed over. Where two
  layers claim the line the tighter span wins, and code no layer claims carries none.

  </details>

## 0.1.0-alpha.170

### Added

- **Marks** — marking a file read asks whether to settle the threads it still holds.

  <details><summary>What it asks</summary>

  `m` and `M` open a box naming the file, or the layer on a reading order, and counting its open
  threads. The first answer settles those threads and marks; the second marks and leaves them open;
  escape marks nothing. The last layer of a file also counts the threads no layer explains, and
  remarks are never counted, because a remark is triaged rather than settled.

  </details>

## 0.1.0-alpha.169

### Fixed

- **Base** — escape closes the base picker and leaves the base as it was.

  <details><summary>What was wrong</summary>

  The picker took escape and did nothing with it. The only ways out were choosing a ref, handing the
  choice back to adiff, or quitting the terminal.

  </details>

- **Editor** — escape closes the list of editors and opens nothing.

  <details><summary>What was wrong</summary>

  Pressing the key with no editor found opened the list, and escape left it on screen. A reviewer who
  did not mean to choose an editor had to pick one anyway.

  </details>

## 0.1.0-alpha.168

### Added

- **Branches** — `b` offers the last five commits as bases, each named by the message of the newest commit it takes in, so reading just what the agent last did is one keypress and a return.

## 0.1.0-alpha.167

### Added

- **Cli** — `adiff resume` opens the review left last in the repository it is run from, and `adiff resume --check` names that branch without opening anything.

### Fixed

- **Review** — A comment the hunks cannot place is matched against every line of the code it quoted, so a comment about a deleted doc comment is no longer hung on the next `*/` in the file.

## 0.1.0-alpha.166

### Added

- **Diff** — A click moves the keys into the pane it landed in, opens the file or layer it landed on in the rail, and stands the cursor on the thread it landed on in the review panel.

- **Review** — `l` on a thread in the review panel reads it in full over the diff — the whole path, every message and the code it was written on, wrapped rather than cut — and a section counts the threads it holds whether its fold is open or shut.

## 0.1.0-alpha.165

### Fixed

- **Review** — A comment is called lost only when its line is gone from the whole file, not merely from the shown hunks, and the ones the branch really moved past are folded into a section of their own that says how many there are and opens with `l`.

## 0.1.0-alpha.164

### Fixed

- **Diff** — A stretch of code takes the first colour the highlighter gives it, so a `.tsx` file no longer paints tag names and identifiers as numbers where the highlighter answered with a name, a type and a constant for the same range.

## 0.1.0-alpha.163

### Fixed

- **Repo** — `pnpm check-body` refuses a pull request body that says who reported a change, carries a private repository or ticket, or runs past 300 characters of prose, and `pnpm lint` holds every change intent, wiki page, PRD, the changelog and the README to the same rules.

## 0.1.0-alpha.162

### Fixed

- **Layers** — Marking a file read on one layer no longer marks it read on the others. Where several layers claim one file, `m` records the layer's own runs, and the file counts as read once every layer's runs of it are read.

## 0.1.0-alpha.161

### Fixed

- **Diff** — `e` opens a line inside its project — an editor that takes a folder is handed the branch's worktree with the file, and every editor is started in that worktree — and a command you type yourself is offered back as the command to keep.

## 0.1.0-alpha.160

### Added

- **Diff** — The sheet of keys carries a legend along its foot, naming each mark a thread can carry, the remark mark, and the marks for your words and the agent's.

- **Diff** — the editor a line opens in is chosen in the terminal, from the editors found on your machine.

  <details><summary>What was wrong</summary>

  A reviewer with no editor in the environment was told to set `$VISUAL` or edit the settings file —
  a chore instead of an editor. Pressing the key now offers the editors found on the path, narrowed by
  typing, and a command typed in full is accepted; choosing one opens the line straight away.
  Changing it later is in the command palette, and one key there hands the choice back to the
  environment.

  </details>

### Fixed

- **Review** — The panel quotes the code a comment was written on when the diff can no longer place it, and going to it says the diff no longer has that line.

- **Report** — A bug report names the cursor's row with the same number it marks that row with in the code around the cursor.

- **Diff** — A thread's stand is drawn as one circle at one size, `○ ◎ ◉ ●`, where the quarter-filled and half-filled circles were drawn at sizes of their own.

## 0.1.0-alpha.159

### Fixed

- **Diff** — a thread under a line marks the reviewer's own words, and two threads on one line read oldest first with a rule between them.

  <details><summary>What was wrong</summary>

  The agent's answers carried an arrow and somebody else's remark carried a handle, but the reviewer's
  own comment had no mark at all, so it read as a continuation of the heading above it. Two threads on
  one line ran together with nothing between them, newest drawn first, so a conversation read backwards
  and it was not clear who said which part.

  </details>

## 0.1.0-alpha.158

### Added

- **Diff** — `e` opens the line under the cursor in your editor, found from the environment or set in the settings file.

  <details><summary>Why</summary>

  Reading a diff is where a reviewer decides to change something, and the file and line are already
  under the cursor. `$VISUAL`, then `$EDITOR`, then whatever launched adiff — VS Code, Cursor,
  Windsurf, Zed and JetBrains all say so in the environment — and a known editor gets its own line
  flag, so `code` becomes `code --goto file:line`. Set `editor` in the settings file to override it.

  </details>

## 0.1.0-alpha.157

### Added

- **Branches** — `b` sets what this branch is compared against, from the list of refs the repository has.

  <details><summary>Why</summary>

  A reviewer who could see the base was wrong — the row says what each branch is stacked on — had to
  leave the terminal, remember `adiff base set`, and come back. `b` opens the refs newest first,
  narrowed by typing, and a ref you type that is not listed is still tried, so a tag or a commit works.
  `ctrl+x` hands the base back to adiff's own guess.

  </details>

## 0.1.0-alpha.156

### Fixed

- **Skill** — the skill tells an agent to claim the runs a layer explains, where it used to recommend a span over the whole file.

  <details><summary>What was wrong</summary>

  The skill said a span from line 1 to past the end of the file "covers a file whatever happens to it",
  against a tight range that "goes stale on the next push". An agent following that writes a reading
  order whose every layer claims the whole file, and the terminal then draws the whole diff for each
  one — eleven layers over one file meant reading it eleven times. Staleness is the cheaper problem:
  adiff says when a set is stale.

  </details>

## 0.1.0-alpha.155

### Added

- **Report** — a bug report says the base, the preferences away from their default, what the reading order holds, whether remarks are read, the shape of the file on screen, and the slowest actions.

  <details><summary>Why</summary>

  Two reports cost a day between them. Neither said which base the diff was computed against, that the
  branch had a reading order at all, or whether the slow thing took three seconds or thirty — so each
  one had to be reproduced by hand against a real repository before it could be read. Counts, spans,
  flags and timings name nothing, so they are in a minimal report too; a layer's title is the agent's
  prose, so a minimal report says which layer by number.

  </details>

- **CLI** — `layers set` says how many hunks more than one layer claims, which coverage cannot express.

  <details><summary>Why</summary>

  A reading order whose layers all claim the whole diff reports perfect coverage, and so does one
  whose layers each claim their own run. The number that tells them apart was the one nothing counted.

  </details>

## 0.1.0-alpha.154

### Fixed

- **Layers** — a layer shows the changed lines it claims, and the lines another layer claims are one line saying which layer that is, even inside the run it is showing.

  <details><summary>What was wrong</summary>

  A reading order written one layer to a commit splits a long run of changed lines between several
  layers. Scoping a layer to whole runs still drew all of a 276-line run for every layer that claimed
  any line of it, so a reviewer walking eleven commits read the same block eleven times.

  </details>

## 0.1.0-alpha.153

### Fixed

- **Layers** — a layer shows the runs it claims, and a change another layer explains is one line saying which layer that is.

  <details><summary>What was wrong</summary>

  Eleven layers over one file drew that file's whole diff eleven times, with the layer's words landing
  somewhere different each time and nothing saying which part you were meant to be reading. A layer
  whose runs sat at line 1,600 also opened at line 800 and left you to find them.

  </details>

## 0.1.0-alpha.152

### Fixed

- **Search** — what is found is ordered by how near it is to you — your file, then the branch's files, then the rest — with declarations marked and tests, prose and data last.

  <details><summary>What was wrong</summary>

  Searching a monorepo for a common name handed back every place git happened to print, in git's
  order: twenty-three thousand rows, with the file you were reading somewhere in the middle and
  `.txt` corpora, Dockerfiles and documents above the code. The count for each distance is said now,
  so a name with ten places in your file and twelve hundred elsewhere says both.

  </details>

- **Search** — a search waits for two letters, and an answer that arrives for a word you have moved on from is dropped.

  <details><summary>What was wrong</summary>

  Typing `i` on the way to `identity` searched for `i`, which in a monorepo is twenty-two thousand
  places; the answer landed after the later ones and the list then showed the places for `i` under
  the word `identity`.

  </details>

### Performance

- **Search** — searching a monorepo for a name costs one git pass over hit lines, not one per keystroke over every neighbouring line.

  <details><summary>What was wrong</summary>

  Every search asked git for two lines of context around every match — 6,832 lines for one name in a
  monorepo against 1,421 hits — and then scanned all of them once per match to build the neighbours
  of places nobody was looking at. At typing speed each keystroke started another one, so typing a
  name of eight letters started eight, each queued behind the last. A search now reads hit lines
  only, reads the neighbours of the one place under the cursor, waits until you have stopped typing,
  and runs beside the terminal rather than in front of it.

  </details>

## 0.1.0-alpha.151

### Fixed

- **Footer** — the footer says one thing at a time, so reading the pull request no longer sits beside what you just did.

  <details><summary>What was wrong</summary>

  Reading the branch again while the pull request was still being read left two messages in the
  corner — `reading the pull request  read the branch again` — which reads as two things happening to
  you rather than one. The reading line now shows where nothing else is being said.

  </details>

## 0.1.0-alpha.150

### Breaking

- **Preferences** — the pull request's remarks are read only after you turn "Read the pull request's review" on.

  <details><summary>What changed</summary>

  adiff read every branch's pull request as soon as you opened it, whether or not you wanted its
  review in the terminal. The preference is off for everyone, so a repository with nothing to read
  costs nothing. Turn it on under `,` in the review, or with `adiff config set --name remarks --value on`.

  </details>

### Fixed

- **Review panel** — the box you reply to a remark in quotes the remark and says the reply goes to the pull request.

  <details><summary>What was wrong</summary>

  `c` wrote a comment for the agent and `R` posted publicly on the pull request, and both opened the
  same box over the same lines of code, with the same "send it" underneath.

  </details>

### Performance

- **Review** — reading a branch's remarks takes 0.75s, down from 2.7s on this repository, and the diff no longer waits for it.

  <details><summary>What was wrong</summary>

  Pressing `r` sat there. Every reload listed the pull requests, looked one up, asked who owned the
  repository and only then read the threads — four round trips to GitHub before the diff came back.
  It is one request now, it runs behind the diff, and the footer says it is reading the pull request
  until the remarks land.

  </details>

## 0.1.0-alpha.149

### Fixed

- **Agent skill** — the drafting rules name `draft send` as the reviewer's command instead of denying it exists.

  <details><summary>What was wrong</summary>

  The skill told an agent "There is no command that dispatches, on purpose", and `draft send` dispatches
  — it posts every held comment to the pull request as one review. An agent that found the command had
  been told it did not exist, which is a reason to think the skill is stale rather than a reason to
  leave the command alone. The rule is the same as it always was, and now it says which command it is
  about. PRD 012 carried the same sentence and says the same thing now.

  </details>

## 0.1.0-alpha.148

### Added

- **Diff** — the remarks left on a branch's pull request are read in the review, and accepting one hands it to the agent as your own comment.

  <details><summary>How it goes</summary>

  A review on the pull request shows up against the code it is about, with the handle that left it.
  `A` accepts a remark, which writes a comment in your name and sends it to the agent; `c` accepts it
  in your own words; `X` dismisses it, reversibly, without touching the pull request; `o` opens the
  pull request. The review panel lists what is still untriaged, and the walk to the next comment stops
  on remarks too.

  A remark never reaches the agent on its own. `comment take` cannot return one, and `adiff remark
  list` is how an agent reads them when you ask it to.

  </details>

## 0.1.0-alpha.147

### Breaking

- **CLI** — `adiff skill refresh` is gone, and `npx skills update adiff` updates the skill instead.

  <details><summary>What changed</summary>

  `skill refresh` looked in `.claude/skills/adiff/SKILL.md` and nowhere else. On Codex, Cursor,
  OpenCode or anything else it found nothing and reported no changes rather than saying it had not
  looked. The skills CLI also installs a symlink by default, so on an ordinary install there was
  nothing there to rewrite that the next `skills update` would not undo.

  Keeping a second updater working meant matching a registry of seventy-seven agent directories that
  the skills CLI already maintains. `npx skills update adiff` works for every agent and every install.
  An agent holding a skill a version behind gets a refused command with a `suggestion` naming the fix,
  which is what `describe` is for.

  </details>

### Fixed

- **Upgrade** — an upgrade names the command that brings the skill up with it.

  <details><summary>What was wrong</summary>

  Upgrading adiff left the skill describing the older build, and the line that used to say otherwise
  only ever appeared for a Claude Code install that had been copied rather than linked. The version
  installed is still the second-to-last line; under it sits the one thing left to do.

  </details>

- **README** — the install command no longer picks an agent for you.

  <details><summary>What was wrong</summary>

  The documented command was `npx skills add … -g -y -a claude-code`, which installed the skill for
  Claude Code whatever agent the reader actually used, and `-y` suppressed the question that would
  have asked them. The question is the agent picker. `--agent codex`, repeated, or `--agent '*'`
  answers it up front.

  </details>

## 0.1.0-alpha.146

### Fixed

- **CLI** — `adiff skill refresh` works on the Homebrew install, where it used to fail every time.

  <details><summary>What was wrong</summary>

  `skill refresh` found the skill it ships by walking up from its own module until it saw
  `skills/adiff/SKILL.md` on disk. That file is in the npm package and in a checkout, and it is not in
  the compiled binary Homebrew installs, so the command failed with "not found beside this build" and
  a suggestion that blamed the directory it was writing to. The skill now travels inside the build.

  This was the mechanism that answers a skill drifting from the adiff beside it, and it did not work on
  the route the README leads with.

  </details>

- **Upgrade** — `adiff upgrade` says when it could not rewrite the installed skill.

  <details><summary>What was wrong</summary>

  `upgrade` ran `skill refresh` and mapped any failure to "nothing was refreshed", so an upgrade whose
  skill refresh failed read exactly like one with no skill installed. That is why the Homebrew failure
  above went unnoticed.

  </details>

- **CLI** — `skill refresh` leaves a skill the skills CLI owns alone, and reports it as linked.

  <details><summary>What was wrong</summary>

  `npx skills add` installs a symlink by default. `skill refresh` wrote straight through it, editing a
  clone inside that tool's cache — which the next `npx skills update` silently reverted. Two tools were
  overwriting one file in turn. A link is now reported and left as it is.

  </details>

## 0.1.0-alpha.145

### Fixed

- **Bug report** — a minimal report carries nothing that names the machine, the repo, the branch or the file.

  <details><summary>What was wrong</summary>

  `ctrl+t` said the report left out file names, code and key history, and then printed the hostname,
  the repo path, the branch and the current file anyway. A reviewer who was told the report was safe
  to paste into a public issue published all four. A minimal report now carries only what a
  maintainer needs and a reviewer can share: the adiff and Node versions, the platform, the terminal
  size, the screen and focus, the count reviewed, and the kind of the last internal failure. The
  failure's message is left out too, because an error message routinely carries an absolute path — an
  `ENOENT` names the file it could not open. A full report is unchanged.

  </details>

## 0.1.0-alpha.144

### Fixed

- **Home screen** — the branch list is headed `BRANCH` and counts `3 branches`, where it said worktree.

  <details><summary>What was wrong</summary>

  The list of work waiting was headed `WORKTREE`, and the line above it counted worktrees. adiff talks
  about branches everywhere else, so the reviewer had two words for one thing on the first screen they
  see.

  </details>

- **Keys** — the keys that reread the list and jump to its ends name branches, not worktrees.

## 0.1.0-alpha.143

### Breaking

- **CLI** — `adiff init` is gone, and the skill is installed with `npx skills add Newbie012/agent-diff --skill adiff`.

  <details><summary>What changed</summary>

  `init` wrote a passage into `AGENTS.md` and a `CLAUDE.md` importing it, kept between sentinels so it
  could be found and replaced, and wrote the skill only if you also asked for it. Editing two files a
  whole team shares bought nothing the skill does not already do — an agent finds a skill by its
  description without being told to look — and a command whose whole job was fetching one file had to
  be installed, learned and kept in step with the skills CLI's own.

  Getting started is now installing adiff and installing the skill. adiff writes nothing into a
  repository. If you ran the old `init`, the block between `<!-- adiff:begin -->` and
  `<!-- adiff:end -->` in `AGENTS.md` and `CLAUDE.md` is yours to delete; nothing reads it any more.
  `adiff skill refresh` still brings an installed skill up to the build running beside it.

  </details>

### Fixed

- **Diff** — a comment stays on its line when the agent edits that line by a few characters.

  <details><summary>What was wrong</summary>

  A comment was placed by matching its snippet exactly, so making the small edit the comment asked for
  took the comment off the diff along with the old wording. Asking for `seed: (driver, network)` to
  become `seed: ({ driver, network })` cost the reviewer both the comment and the answer to it: the
  thread was answered, but only the review panel showed it. A line that is nearly the same — at most
  one character changed in four — now keeps the comment. A short line still has to match exactly, so
  nothing lands on a stray brace, and code the agent genuinely replaced still goes to the panel.

  </details>

- **Diff** — the terminal shows the diff against the base it was opened with.

  <details><summary>What was wrong</summary>

  `adiff review open --base <ref>` took the flag, validated it, and threw it away. The terminal always
  read the branch against the base it would have guessed, so someone reviewing the one commit they had
  just asked for got the whole stacked branch instead — 44 files where the base gave 1 — with nothing
  on screen to say the base had been ignored. Every command that answers in JSON honoured it, which
  made the terminal look right until you counted the files.

  </details>

- **Diff** — `review pane` carries a base into the pane it opens and the command it reports.

  <details><summary>What was wrong</summary>

  The same flag was dropped one function over, so a pane opened for an agent showed a different diff
  from the one the agent was told to open, and the command in the answer could not be pasted to
  reproduce it.

  </details>

## 0.1.0-alpha.142

### Fixed

- **Diff** — a comment moves to wherever its code went when the agent edits the file above it.

  <details><summary>What was wrong</summary>

  A comment was drawn at the line number it was written at. When the agent added or removed lines
  above that code, every comment in the file stayed on its old number and pointed at whatever had
  moved into it. A comment carries the exact snippet it was written against, and that is now what
  places it.

  </details>

- **Diff** — a comment whose code the agent rewrote is not drawn against the line that took its place.

  <details><summary>What was wrong</summary>

  When the code a comment was about was changed rather than moved, there was nothing to move the
  comment to, and it stayed on its old line — reading as a remark about code it was never about. Such
  a thread is now left off the diff and kept in the review panel, which says it is not in the diff.

  </details>

- **Diff** — an answer with more than one line keeps its lines.

  <details><summary>What was wrong</summary>

  An agent's answer and a reviewer's reply were flattened to a single paragraph, so a bulleted answer
  read as one run-on sentence. The reviewer's own comment kept its breaks, so the two sides of a
  thread were drawn by different rules.

  </details>

## 0.1.0-alpha.141

### Fixed

- **CLI** — `comment take --wait` refuses a number of seconds it cannot honour instead of answering as though nothing arrived.

  <details><summary>What was wrong</summary>

  `--wait` was read with nothing checking it. A value that was not a positive whole number of seconds
  — a word, an empty value, a zero — fell through to a single poll and answered
  `{"ok":true,"comments":[]}` at once. That is byte for byte what an expired wait answers, so an agent
  that asked to listen for an hour was told "nothing arrived" and reported itself armed while it was
  not listening at all.

  `--wait` now takes a whole number of seconds from 1 to 86400 and refuses anything else on stderr
  with exit 2, naming the most it takes. `--help` and `adiff describe` say the bound. An empty answer
  now only ever means the inbox was empty.

  </details>

## 0.1.0-alpha.140

### Added

- **Comment delivery** — with `hold` on, a comment waits with the others until `C` sends them to the agent as one review.

  The review panel lists what is waiting under *Waiting to be sent*, the footer counts it, `X` drops the one under the cursor, and leaving with comments still waiting says so before it lets you go. Nothing waiting is a sent comment: it has no id the agent could answer and it is not in the inbox until it goes.

## 0.1.0-alpha.139

### Added

- **Preferences** — `,` opens a screen listing what adiff does, and turns any of it on or off.

## 0.1.0-alpha.138

### Fixed

- **Review panel** — the cursor keeps its place when you settle a thread, so the next one comes to it.

  <details><summary>What was wrong</summary>

  Settling followed the thread into the Settled section at the bottom of the panel, so closing a
  column of threads meant walking back up to the top after every one.

  </details>

- **Keys** — tab moves to the next pane on the screen instead of bringing the file list back.

  <details><summary>What was wrong</summary>

  Hiding the file list with `t` and then pressing tab reopened it, so there was no way to move
  between the diff and the review panel with the room the file list had been taking.

  </details>

## 0.1.0-alpha.137

### Added

- **Keys** — `t` shows or hides the file list on its own, leaving the review panel where it is.

  <details><summary>What was wrong</summary>

  `z` hid the file list and the review panel together, so reading a wide diff beside your comments meant hiding both and bringing one back — `z` then `a`, which works by accident of composition rather than because anything offers it.

  </details>

### Fixed

- **Diff** — a layer's prose carries a rule down its margin, so it cannot be read as the file.

  <details><summary>What was wrong</summary>

  The prose sat between two lines of code with no line number, no marker and nothing else to say it was not part of the file, so a note about the change below it read as stray markdown someone had committed.

  </details>

- **Footer** — a stale reading order says which key asks for a new one.

  <details><summary>What was wrong</summary>

  The header said `layers stale` and stopped there, and `L` was in neither footer, so the one thing to do about it was only findable by reading the key sheet. The header now names the key, and the footer offers it while the order is stale.

  </details>

### Performance

- **Diff** — turning to the next file takes about 15ms, down from about 77ms.

  <details><summary>What was wrong</summary>

  Every turn read the whole file at both ends of the diff before the screen moved, and those two reads exist only to feed syntax highlighting. The diff itself is already in memory, so the file now opens straight away and the colour follows it.

  </details>

## 0.1.0-alpha.136

### Fixed

- **Layers rail** — the wheel keeps working after a flick, and moves one file per notch.

  <details><summary>What was wrong</summary>

  The guard that stopped a trackpad flick running on past the gesture was never cleared when a move failed, so after one bad load the rail stopped answering the wheel entirely. It is cleared whatever happens now, and a notch that arrives mid-load is remembered rather than thrown away, so movement keeps up with the gesture instead of dropping out of it.

  The wheel was also registered twice over the file list — once on the pane and once on the text inside it — so a single notch moved two files.

  </details>

- **Key sheet** — `?` fills the screen and lays the keys out in two columns under their section headings.

  <details><summary>What was wrong</summary>

  Fifty keys were drawn in one narrow column the same size and shape as the command palette, so it scrolled even on a tall terminal and the category was repeated on every row instead of heading a section. The two columns fit most of the sheet at once, the headings say what each group is, and the space the repeated category took goes to the descriptions, which were being cut mid-word.

  </details>

- **Review panel** — opening the panel puts the keys on it, and closing gives them back to the pane you came from.

  <details><summary>What was wrong</summary>

  `a` opened the panel and left the keys wherever they were, so the comments you had just asked to see could not be moved through without a second press of `tab`. Closing it sent the keys to the diff whatever you had been reading before, so opening and closing the panel quietly moved you off the file list. The panel is left alone when there is nothing in it to read.

  </details>

### Performance

- **Diff** — the diff is not handed to the highlighter again when only the pane width changed.

  <details><summary>What was wrong</summary>

  Toggling the review panel reassigned the code pane's contents even though the text was identical, which starts a fresh parse and draws the file unhighlighted until it finishes.

  </details>

## 0.1.0-alpha.135

### Added

- **Changelog** — a release note groups what changed under Breaking, Added, Fixed and Performance, and names the part of adiff each entry is about.

  <details><summary>What it looked like before</summary>

  A release was a run of paragraphs. Five fixes in one pull request arrived as one story, with no way to tell a fix from a new behaviour, or to find the part of adiff a line was about without reading all of it.

  </details>

### Fixed

- **Review panel** — a thread says whether the agent has actually picked your comment up.

  <details><summary>What was wrong</summary>

  Everything unanswered was filed under "With the agent", which claimed custody adiff had no way to know about. `comment take` returned everything still owed an answer and left no trace, so a comment sent a second ago, one an agent had been working on for ten minutes, and one on a branch where no agent has ever run were the same thing on screen. Threads sit under "Not picked up" until something collects them, and "Picked up, no answer" after.

  </details>

- **Diff** — a thread head says how long ago the comment was picked up.

  <details><summary>What was wrong</summary>

  Every unanswered thread read `sent`. A comment an agent collected and then went away without answering — the case worth noticing — looked exactly like one written a second ago. It reads `picked up 40m ago` now.

  </details>

## 0.1.0-alpha.134

### Fixed

- **Layers rail** — a wheel still moves a file at a time, but stops when you do.

  <details><summary>What was wrong</summary>

  Each tick was queued as its own task behind a file load, so a trackpad flick left a backlog that carried on walking the review long after the gesture ended. A tick that arrives while a move is still loading is dropped rather than queued. The file tree keeps every tick, since moving that list loads nothing.

  </details>

- **Layers rail** — titles, directories and file names step in evenly, the way the file tree already did.

  <details><summary>What was wrong</summary>

  A directory sat one column left of the layer title above it and two right of the file names below it — three ragged edges rather than a hierarchy. A directory too wide for the rail was also hard-cut at the pane edge, because the shortener could return something longer than the room it was given.

  </details>

## 0.1.0-alpha.133

### Fixed

- **Changelog** — CHANGELOG.md reads newest first, ordering versions as numbers rather than as words.

  <details><summary>What was wrong</summary>

  alpha.9 sat between alpha.90 and alpha.89, and the newest release was nowhere near the top. The release pages were always right; only the generated file was wrong.

  </details>

## 0.1.0-alpha.132

### Fixed

- **Layers rail** — the cursor stays on the rail when you collapse the layer you are reading.

  <details><summary>What was wrong</summary>

  Collapsing took the cursor off the whole rail — nothing said where you were, and the layer read like one you had not started. A collapsed layer holding the cursor carries it on its title row now.

  </details>

- **Layers rail** — `r` picks up rewritten layers without leaving the rail cursorless and `l` dead.

  <details><summary>What was wrong</summary>

  After the agent rewrote the layers, the layer holding your file was collapsed, the rail had no cursor, and `l` did nothing at all, because both were still keyed to the layer index from before the reload. The index is recomputed from the file the cursor is on.

  </details>

- **Reading order** — a first layer naming no file in the diff opens the review at the first file, not the last.

  <details><summary>What was wrong</summary>

  One bad path from the agent was enough. Finding a place in the reading order looked for file 0 in layer 0, failed because layer 0 held no files, and fell back to the first appearance of diff-order file 0 — wherever the layers happened to put it. It lands on the first entry of the reading order now.

  </details>

- **Layers rail** — a file two layers both claim counts as two stops, so the counter follows `]`.

  <details><summary>What was wrong</summary>

  The counter de-duplicated the reading order and took the first match, so it read `file 1 of 3` at the end of the walk and `]` looked dead on the press between the two copies. The cursor bar is also limited to the layer being read, so the rail can say which copy you are on.

  </details>

- **Layers rail** — a layer whose spans name nothing in the diff says what it was pointing at, and keeps its note.

  <details><summary>What was wrong</summary>

  It drew a bare title with no files, no count and no note, while `adiff layers show` knew exactly what had happened. It says `nothing in this diff: pkg/ghost.ts` now. A note stays out of the rail everywhere else — the diff carries it there — but a layer with no file has nowhere else to put it.

  </details>

## 0.1.0-alpha.131

### Fixed

- **Diff** — a file whose content did not change says what did — `mode changed, 100644 to 100755`, or `renamed from pkg/gizmo.ts`.

  <details><summary>What was wrong</summary>

  Making a file executable, or renaming it, showed a diff pane containing a single bare line number and nothing else — no cursor, no explanation, and `j` did nothing because the pane had no rows. git reports both; adiff dropped the lines. The diff is shown underneath when there is one.

  That bare line number was a patch with no rows being given one blank display row and numbered. No patch can end up with no rows now, and a row that sits on no line of either side no longer borrows a number — which also cleans up the "no newline at end of file" marker.

  </details>

## 0.1.0-alpha.130

### Fixed

- **File tree** — the review opens with the folder holding your file already open.

  <details><summary>What was wrong</summary>

  In a repo with enough files that folders start collapsed, the folder holding the opening file was collapsed too — so nothing in the rail was marked, and the only way to see where you were was to press `l`. With forty-five files across five folders, seventeen of twenty-seven rail rows sat empty while the current file was hidden.

  </details>

## 0.1.0-alpha.129

### Fixed

- **Marks** — one glyph per idea — `▎` is the cursor everywhere, `○ ◐ ●` is one three-state ring for a thread, `✓` means nothing left to do.

  <details><summary>What was wrong</summary>

  Five marks were carrying twelve meanings. `✓` meant a reviewed file, a settled thread and a sent one — the last of which is the opposite of done. `○` meant "this line has a thread", "this thread is unread" and "this file is in the diff". `•` drew the same idea as `○` differently, `·` was a bullet and a separator at once, and `▎` was the cursor everywhere except the file tree, which used a background tint instead.

  The ring is drawn identically in the diff gutter, the review panel, the file tree badge and the layers rail: waiting on the agent, answered, waiting on you. `▾`/`▸` are disclosure only, and `·` is a separator.

  </details>

- **File tree** — the badge counts only threads still open, so it stops promising work that is already settled.

- **File tree** — the Nerd Font file and folder icons are gone, and the two columns they took go to the path.

- **Diff** — lines are no longer marked for a comment you removed.

## 0.1.0-alpha.128

### Fixed

- **Diff** — a file whose name is not plain ASCII is in the review.

  <details><summary>What was wrong</summary>

  git quotes such paths by default, adiff could not read the quoted form, and the file was dropped from the diff entirely — absent from the tree, absent from the count, unreachable by `]`, with nothing saying so. `layers set` reported it to the agent as vanished while it existed, and with layers set the same diff reported one more file than without.

  </details>

- **Layers rail** — a layer whose files you have all read still says so after `f` hides them.

  <details><summary>What was wrong</summary>

  The tick reverted and the layer looked unstarted, because the tally counted the visible files rather than the layer's own.

  </details>

- **Layers** — the leftover layer no longer claims nothing is left over while listing a file.

  <details><summary>What was wrong</summary>

  It could say "0 runs of changed lines the layers do not account for" above a file it was listing. It says what is actually left over now.

  </details>

## 0.1.0-alpha.127

### Fixed

- **Diff** — the pinned scope keeps the levels nearest the code rather than the ones furthest away.

  <details><summary>What was wrong</summary>

  Deeply nested code pinned the four scopes furthest from the code — so at twelve levels of nesting you were told the class and never the function you were reading. It pins the outermost one for orientation and the innermost ones for where you are, and marks the outermost with `⋯` when levels between were dropped.

  </details>

## 0.1.0-alpha.126

### Fixed

- **Layers** — a layer's note about a changed line sits above the change, not inside it.

  <details><summary>What was wrong</summary>

  When a line is replaced, git shows the old and the new one after the other, and the note was drawn between them — so four rows of prose split the one pairing a diff exists to show, on the first screen of the review.

  </details>

## 0.1.0-alpha.125

### Fixed

- **Footer** — a key that toggles something says which way it will go.

  <details><summary>What was wrong</summary>

  `f hide read` read the same whether files were hidden or shown — and the filter survives a restart, so you could open a review with files missing and nothing on screen saying so. It reads `f show read` while hiding now. Same for `f hide settled`, and `X` offers `restore` when the thread under the cursor has been removed.

  </details>

- **Layers** — `L` asks for a reading order about the branch, not about the line the cursor happened to be on.

  <details><summary>What was wrong</summary>

  The request landed as a comment card on an arbitrary import, so the agent was told to write a reading order in a thread about a line that had nothing to do with it. It is anchored to the start of the diff now, and says up front that it is about the branch.

  </details>

- **Layers rail** — every changed file has a place in the rail, including one with no changed lines.

  <details><summary>What was wrong</summary>

  A binary file, say, belonged to no layer and never reached the leftover layer either, so the rail listed seven of eight files, the two rails disagreed about the count, and `]` could never reach the eighth.

  </details>

- **Footer** — `→ N columns cut off` counts only columns that are cut, and names the key that pans.

## 0.1.0-alpha.124

### Fixed

- **Comment delivery** — `draft send` keeps the comments the forge did not take.

  <details><summary>What was wrong</summary>

  A send the forge only partly accepted deleted every draft it had asked about and reported success, so comments the pull request never received were gone from disk. Only drafts the forge names back are cleared; the rest stay held, the answer says how many landed and how many are still waiting, and sending again sends only those. A reply adiff cannot read confirms nothing rather than everything.

  </details>

- **Comment delivery** — two sends at once post one review, not two identical ones.

  <details><summary>What was wrong</summary>

  They used to race, each reading the whole set and each posting it. A send now holds a lock across the whole cycle, and a second one finds nothing left to send.

  </details>

## 0.1.0-alpha.123

### Fixed

- **Diff** — a change you can only see in the whitespace is marked.

  <details><summary>What was wrong</summary>

  Adding a trailing space, or turning spaces into a tab, showed a removed line and an added line that read identically. Trailing spaces and tabs on a changed line are marked now. Copying still takes the bytes that are in the file.

  </details>

## 0.1.0-alpha.122

### Fixed

- **Diff** — a file with no newline at the end says so.

  <details><summary>What was wrong</summary>

  git reports it and adiff dropped the line, so a change to a file's last byte showed as two lines that read identically with nothing to tell them apart.

  </details>

- **Store** — the lock around a review's state is patient enough for a loaded machine.

  <details><summary>What was wrong</summary>

  Four writers arriving at once on a busy box could exhaust its retries and lose a write.

  </details>

## 0.1.0-alpha.120

### Fixed

- **Diff** — copying across a collapsed gap no longer puts adiff's own `⋯ 103 lines hidden` marker on the clipboard.

- **Diff** — `y` copies the selection you made even when the cursor is resting on a comment.

- **Footer** — the two numbers on screen say what they count — `4 lines selected` against `2 lines copied`.

  <details><summary>Why they differ</summary>

  A change shows both its old and its new line, and copy takes the one you are keeping.

  </details>

## 0.1.0-alpha.119

### Fixed

- **Diff** — a collapsed gap says what its keys do — `⋯ 26 lines hidden · l opens 10, F opens all`.

  <details><summary>What was wrong</summary>

  The old text did not say that `l` reveals ten at a time, so on a large gap it looked like nothing was happening, and it never mentioned `F`, which opens the whole file at once. A gap smaller than one press now says `l opens them`.

  </details>

## 0.1.0-alpha.118

### Fixed

- **Review panel** — a comment you take back is called removed everywhere.

  <details><summary>What was wrong</summary>

  The key called it "remove", the review panel called it "Withdrawn" and the command line called it `remove`/`restore` — three words for one act. The terminal now says what the command line says.

  </details>

- **CLI** — `adiff branch list` calls comments the agent has not answered `unanswered`.

  <details><summary>What was wrong</summary>

  `unread` meant two different things in two answers: on a branch it counted comments the agent had not answered, and on a thread it counted answers the reviewer had not read. `unanswered` is what the screen already labelled it.

  </details>

## 0.1.0-alpha.117

### Fixed

- **Diff** — a binary file says it is binary instead of drawing an empty pane.

  <details><summary>What was wrong</summary>

  git reports it as changed and adiff listed it in the file tree, but opening it showed a pane with nothing in it — indistinguishable from a rendering failure.

  </details>

## 0.1.0-alpha.116

### Fixed

- **Keys** — `g`, `G` and the page keys move the pane you are looking at.

  <details><summary>What was wrong</summary>

  With the file list or the review panel focused they moved the diff cursor instead — invisibly, since you were not looking at the diff — so the only way through a long list was one row at a time. Sixty presses from the bottom of a forty-layer rail to the top.

  </details>

- **Layers rail** — `f` hides files already reviewed while you read layers, as it already did in the file tree.

  <details><summary>What was wrong</summary>

  The same key did something in one rail and nothing in the other, and the header count disagreed with what was on screen.

  </details>

- **Review panel** — a comment on a line hidden inside a collapsed gap can be reached.

  <details><summary>What was wrong</summary>

  It said the comment was outside the diff while the file it belongs to was open on screen. It now opens the gaps and goes there.

  </details>

## 0.1.0-alpha.115

- Caches that outlived the process now live inside the layer that owns them, so a reload after the agent commits reads the real base rather than one remembered from earlier. The store's rename guard was set before the rename it guards, so a second reader could take the path the file had just left; it is a proper cache now, and a second reader waits.

  Child processes are killed when the work that started them is interrupted. Leaving the review used to leave `gh` running behind it, and a cancelled upgrade could orphan a long install.

  A truncated session file no longer crashes the terminal on launch, the store encodes what it writes through the same schema it decodes what it reads with, and several closed unions became switches so that adding a case fails the build rather than falling through.

## 0.1.0-alpha.114

- A comment you withdrew can be brought back from the terminal. `X` used to be a one-key destructive action with no confirm, no undo and no trace — the thread vanished from the diff, from the review panel and from the file counts, and the only way back was a CLI command the message named but the terminal could not run. A withdrawn thread now sits under "Withdrawn" in the review, out of the diff, and `X` on it brings it back.

## 0.1.0-alpha.113

- The reply box shows the thread you are answering. It used to quote code from wherever the diff cursor happened to be — often a different file — and never showed your comment or the agent's answer, so you replied to a question you could not see. It now shows the conversation, and names the range rather than only its last line.

  The header says when a line runs off the right of the pane. Code was cut with no marker of any kind, so two lines that differ only past the edge looked identical.

## 0.1.0-alpha.112

- The review panel says what state a thread is in. A question the agent asked back — the one thing that stops the review until you answer — was filed under "Answered" with the same mark as an ordinary answer. It now has a section of its own at the top, and settled threads have one at the bottom instead of sitting in place with one glyph missing. When there are more threads than fit, the panel says how many are above and below rather than ending mid-list.

  The box a comment is written in stays on screen. Past about seven hundred characters at 80x24 it grew through the pane border, the send hint and the footer, and you carried on typing with the caret off the bottom of the terminal.

  `a` says the terminal is too narrow for the review panel every time, not only the first — it used to toggle an invisible flag and look dead. A path that is not a git repository says so, instead of "nothing to review". The key sheet no longer says "4 of them" while drawing three. And the key sheet and the command palette answer to the words a reviewer would actually type: `resolve` finds settle, `search` finds find, `shortcuts` finds the key sheet.

## 0.1.0-alpha.111

- Removes code nothing called any more, and gives each duplicated constant one home. Nothing about what adiff does changes.

## 0.1.0-alpha.110

- A comment now quotes only the lines it says it is about. A selection that crossed a change stored the old and the new version of every changed line in its snippet while naming only the new side, so the agent was handed code that is not at those line numbers in either version of the file. `--side old` was worse: it silently became a new-side comment on a different line.

  Two writes to one review at the same moment both land. Settling in the terminal while the agent answered from the worktree lost one of them and reported success for both; at twelve at once, five of twelve survived.

  `draft send` no longer throws away a draft written while it was sending, reports what the forge actually took rather than what it was handed, and posts a range as a range instead of a comment on its last line.

  The key sheet names every key a command answers to, so `j` and `k` are findable, and it can be searched by key as well as by name. The footer says how to move before anything else, keeps the highest-ranked keys when the terminal is narrow rather than the last ones, and always keeps the two ways out.

## 0.1.0-alpha.109

- The line under the cursor, and the lines in a selection, keep their colour. It used to be repainted a flat grey with a bright blue gutter, so on the one line you were looking at you could not tell whether it had been added or deleted — the `+` sat at 1.18:1 against its own background. The cursor and the selection now lift the line's own tint instead of replacing it, and the line numbers were lifted out of the 1.6:1 they sat at on a tinted row. Comment bodies are no longer the dimmest text on the screen: they were 3.9:1 while the agent's narration beside them was 8.2:1, which had it backwards.

- The two counters in the header no longer look like the same number. `2/14  3/14 reviewed` put a position and a progress fraction two spaces apart in one colour, with different denominators when a file sat in more than one layer. They now read `file 2 of 14` and `3 reviewed`.

- An option value that begins with two dashes is kept rather than thrown away. `--body "--force is risky here"` used to store the word `true` and report success, so the comment the reviewer wrote was silently replaced. Options can also be written as `--name=value`.

  adiff now refuses what it used to swallow: an option a command does not take, a `--side` that is neither `old` nor `new`, a line number that is not a whole number, and a `--fields` name the answer does not carry. Each refusal names what was given and what is allowed. `--fields` itself is now listed by `adiff describe`, and the nine failures that used to report "Unexpected failure, try again" — an unreachable forge, a git command that failed, a store file that could not be read — say what actually went wrong and that retrying will not help.

- Four things a bug bash of the review terminal turned up.

  Copying a selection that crosses a change put both versions of every changed line on the clipboard, so the paste was code that existed in neither version of the file. It now copies the version being kept, and still copies deleted lines when that is all you picked.

  A comment you were part way through writing is no longer thrown away when the box closes. Escape or ctrl+c keeps it, and reopening on the same lines brings it back. A comment of nothing but spaces is refused with a message instead of reaching the agent as an empty thread.

  A terminal too narrow to draw the review in used to leave it blank for good, with no way back short of restarting. It says it needs more room, and comes back when the terminal does.

- Wrapped lines follow the pane when it grows. Hiding the rails with `z` widened the diff from 66 columns to 148 and the text kept breaking at 62, so the one key that buys the most room did nothing for anyone reading with wrapping on.

## 0.1.0-alpha.108

- `L` in the review asks the agent for a reading order. If the branch has none it asks for one, if the one it has describes an older commit it says so and asks for a fresh read, and otherwise it asks for a revision. The request arrives as an ordinary comment, so the agent picks it up the way it picks up everything else.

- Comments on somebody else's pull request can be drafted rather than sent. `adiff draft add`, `edit`, `drop` and `list` hold a set of comments against a branch, and `adiff draft send` posts them to the pull request as one review. Nothing reaches the forge until it is sent; a pull request that moved, or a forge that cannot be reached, refuses the send and keeps every draft. The agent can read and write drafts and cannot send — the reviewer signs the review.

## 0.1.0-alpha.107

- The key that swaps the rail says where it would take you — `s file tree` while you are reading layers, `s layers` while you are reading files — and it is offered from the diff as well as from the rail. A layer set that has gone stale says so in the header, so you can see it from the file tree and not only from the layers rail.

## 0.1.0-alpha.106

- Layers read as chapters. The rail no longer repeats each layer's note word for word — the diff already shows it above the code it describes — and prints the reading order instead: a numbered title, the directories the layer touches, and the file names under them, with a tick against the ones you have read. It expands as many layers as fit rather than collapsing all but one, marks the current file in the accent colour, and says how many layers sit above and below.

- Making the terminal smaller no longer blanks the review for good. Every panel kept its old width, the draw underneath failed, and nothing was drawn again until adiff was restarted. Mark-and-go-to-next also stopped un-marking a file that was already reviewed.

- `layers set` says which layer it would not take and why, instead of one sentence for five different mistakes. Spans that end before they start, or start before line one, are refused rather than dropped in silence; a layer given both spans and blocks keeps both; `./src/one.ts` is the same path as `src/one.ts`; and `layers show` reports covered, partial and vanished for each layer, not only for the document as a whole.

- A layer in the rail is a card: its title, what it says, and the files it covers, each ticked off as it is reviewed, with a count of how many are done. `]` and `[` walk that reading order from one layer into the next, and switching to the file tree survives a reload.

- Walking a layered review reaches the end of it. Two layers naming the same file used to send `]` and `[` back to the first layer that claimed it, leaving the tail of the review unreachable, and the header counted a file once per layer that mentioned it.

## 0.1.0-alpha.105

- Looking for something no longer re-reads the whole branch on every search, and finds a name however it was capitalised.

## 0.1.0-alpha.104

- Looking for something shows the places as the words are typed, keeps a readable panel before there is anything to show, and never reads the clipboard.

## 0.1.0-alpha.103

- Looking for something opens a box to type in, filled from the clipboard or from what the mouse picked, rather than guessing a name from the selected line. Matches are grouped under the file they are in, and the one under the cursor shows the lines around it.

## 0.1.0-alpha.102

- `?` opens the key sheet again, along with every other binding that is a shifted character: `{`, `}`, `<`, `>`, `+` and `_`.

## 0.1.0-alpha.101

- Ctrl+C on the review says what a second press will do rather than leaving at once, and `adiff config set` refuses a value that is not on or off instead of reading it as off.

## 0.1.0-alpha.100

- A gap hiding a single line is opened as the file is read, rather than spending a row of the screen to say one line is hidden.

## 0.1.0-alpha.99

- What a search found can be narrowed by typing, and each match shows the end of its path and the line it matched rather than a long path cut at the edge.

## 0.1.0-alpha.98

- Finding the selection elsewhere looks for the words the reviewer picked, rather than the longest name on the line they were picked from.

- The file list and the review panel say which of them the keys will reach by how brightly the row under their cursor is lit, rather than with a small glyph beside it.

## 0.1.0-alpha.97

- Every release writes its changes into CHANGELOG.md and says them on the release page, rather than only in an install line.

- Clicking a line puts the cursor on it rather than selecting it, so the arrows afterwards move the cursor and the diff stays where it is.

- Settling or removing a thread from the review panel leaves the cursor where it was, rather than sending it back to the first thread.

## 0.1.0-alpha.96

- Ctrl+C closes the box, key sheet, palette or search that is open over the review, and only leaves adiff when nothing is open over it.

## 0.1.0-alpha.95

- adiff keeps preferences between sessions: wrapping, the sticky heading, the review panel, hiding files already reviewed, hiding settled threads, and the order the review reads in. `adiff config list`, `config get` and `config set` read and write them, and the review remembers a toggle made with a key.

## 0.1.0-alpha.94

- The worktrees are read together rather than one after another, taking about 290ms off opening a review on a machine holding thirteen of them.

## 0.1.0-alpha.93

- Opening a review no longer waits on GitHub before drawing the diff, taking about 2.85s down to about 1.5s on a branch of 131 files.

## 0.1.0-alpha.92

- Opening the hidden lines in a diff reads that one file at whole-file context rather than every file on the branch.

## 0.1.0-alpha.91

- Prose a layer writes about deleted code is shown beside that code, rather than dropped because the file has no new side.

## 0.1.0-alpha.90

- The summary an agent writes with `layers set` is shown above the layers in the review, rather than only in JSON.

## 0.1.0-alpha.89

- The worktree list shows the full name of the branch a review is stacked on, rather than cutting it into something that looks like a different branch.

## 0.1.0-alpha.88

- Sending a comment, settling a thread and removing one no longer re-read the whole branch from git. On a branch of 131 files: sending 220ms to 72ms, settling 162ms to 37ms, removing 171ms to 38ms.

## 0.1.0-alpha.87

- Marking a file reviewed no longer re-reads the whole branch from git, taking it from about 124ms to about 37ms on a branch of 131 files.

## 0.1.0-alpha.86

- Turning past the last file says "last file" instead of doing nothing, and the same at the first file going back.

## 0.1.0-alpha.85

- Page Up, Page Down, Home and End now move through a diff, doing what ctrl+u, ctrl+d, g and G already did.

## 0.1.0-alpha.84

- The count in the header follows the order `[` and `]` move in, so it steps by one instead of jumping about, and a branch named on the command line opens at the top of its tree rather than partway down it.

## 0.1.0-alpha.83

- A thread is redrawn when an answer or a reply lands in it, rather than staying as it was until the branch is read again. A thread the reviewer wrote back to now says it is with the agent instead of claiming it was answered.

## 0.1.0-alpha.82

- A reviewer can write back to an answer. Press `R` on a thread, in the diff or in the review panel, and the reply continues that thread rather than opening a second one about the same line. It reaches the agent through `comment take` like any other comment, carrying the conversation so far, and `adiff comment reply --to <id>` does the same from the command line.

## 0.1.0-alpha.81

- Opening a branch asks git for its diff once rather than four times over, which takes about forty milliseconds off every branch opened or reopened.

## 0.1.0-alpha.80

- A review opened on a named branch waits for that branch rather than for every worktree on the machine, and reads what the branch is made of at once. On a branch of 131 files that is 2.8 seconds down to 1.8.

## 0.1.0-alpha.79

- Opening a review on a branch named on the command line, or coming back to one you left, lands on a row you can comment on rather than on the row standing for hidden lines.

## 0.1.0-alpha.78

- Naming a branch no worktree here is on says so, rather than landing on the worktree list with no word about it.

- A file opens on a line rather than on the row standing for the ones it hides, so the first `c` in a file has something to comment on. `]` and `[` walk every file the branch changed, even when the folder holding them is closed.

- The worktree list is read all at once rather than one worktree after another, so it arrives in about a third of the time on a machine with a dozen of them. The file tree gives its width to names rather than to indenting, and keeps more of them whole.

## 0.1.0-alpha.77

- Copying reaches the clipboard inside tmux and screen, and on Linux and Windows rather than only on a Mac. The terminal is handed back if the review fails to open. The parser the diff is coloured by is shut down with the screen.

## 0.1.0-alpha.76

- The filter above the palette and the sheet of keys is a real text box now, like the one a comment is written in: a caret you can move, word jumps, and selection. `return` in a comment belongs to the box, so `shift+return` breaks a line rather than doing nothing.

## 0.1.0-alpha.75

- The suite runs in three parts at once, so a change reaches a release in about half the time it took.

- Cmd and option in the compose box now do what they do everywhere else: cmd moves to the ends of a line or the draft, option moves by word, and a key held with a modifier is never typed. Letting go of shift after growing a selection opens the comment on it.

- The box a comment is written in is opentui's textarea now, rather than one written here: the caret is the terminal's own, and undo, selection, and word and line movement come with it. Cmd and option keys the box does not carry by default are added to it.

## 0.1.0-alpha.74

- The box a comment is written in behaves like one: the caret is the cell it stands on rather than a character shifting the words, and the arrows move a line at a time through the wrap. `shift` with an arrow grows the selection to comment on.

## 0.1.0-alpha.73

- The README is short: install, `adiff init --write --skill`, and ask your agent to onboard you. The full handover with layers and coverage moved to `docs/handover.md`. The compose panel no longer offers a key that was removed.

- Everything drawn on the screen can be selected and copied, including the palette, the sheet of keys and the search results, which were drawn by a widget that hid its text. A selection clears on the next key. The row the cursor is on is washed rather than dotted, and the arrows walk between files.

## 0.1.0-alpha.72

- Dragging inside one line copies the characters it covered. The wheel belongs to the review again, so scrolling and then pressing an arrow no longer throws the view back. `S` turns the pinned scope off. Settling from the panel keeps the cursor on the thread it settled.

## 0.1.0-alpha.71

- `f` on the review panel hides the threads already settled, the way it hides files already read on the file list. The same key puts away what is done in whichever pane is in focus.

## 0.1.0-alpha.70

- The published binary is attached to the release compressed as well as raw, and Homebrew and `adiff upgrade` both take the compressed one. An install downloads about 25MB rather than 73MB, and unpacks to the same binary.

- Dragging over the code itself copies it, not only over the line numbers. Turning to another file starts at the top of it rather than keeping where the last one was scrolled to. A bug report names the adiff version it came from.

## 0.1.0-alpha.69

- A comment whose lines have left the diff can be read, settled and removed from the review panel. Settling or removing a thread marks its answers read, so nothing is left counted as unread once it is closed.

- The footer names the keys of the pane in focus, rather than one row for the whole screen. The sheet behind `?` filters as you type and groups keys narrowly. The wheel moves one row a notch, and an arrow after it moves the cursor into view instead of dragging the view back.

## 0.1.0-alpha.68

- Colours land on the words they belong to: a file edited after the review opened no longer draws old colours over new lines. Loading a grammar no longer holds up the keyboard. The wheel over the file list moves the list, rather than opening each file it passes.

- Dragging over lines in the diff copies them when the drag ends, and they stay selected. `y` copies the line the cursor is on without selecting first, or the whole answer when the cursor is on one. On a Mac the text reaches the pasteboard even when the terminal drops the escape.

- A comment goes to the agent when it is written. Staging one for a review sent later is gone, with the screen that listed what was held back: `comment stage`, `comment edit` and `review send` are removed, `ctrl+s` in the compose panel is the only way out, and `comment send` is the only way to send.

- A comment taller than the screen is walked a page at a time, rather than stepped over in one press. The wheel carries on from where the pane is: the first notch after scrolling past a comment no longer jumps somewhere else.

## 0.1.0-alpha.67

- `f` hides the files you have already reviewed, so a long branch stops being mostly done files. The file you are on stays, whatever its state. Scrolling over the file list now walks it, and the review panel reads newest first with `O` to turn it around.

- `D` settles every answer you have already read, so a long review stops making you scroll past points you are done with. Only threads the agent answered and you opened are settled — nothing unanswered or unread is closed behind your back.

## 0.1.0-alpha.66

- adiff is built on the release candidate of Effect rather than a beta from eight releases back. Nothing about using it changes; the suite runs a little quicker.

## 0.1.0-alpha.65

- A bug report carries the notices you were shown and a clock against every step, so what you saw and how long you sat there survives into the report. The agent skill also stops claiming a comment is handed over once — it now comes back until it is answered.

## 0.1.0-alpha.64

- Typing `adiff` works on a Node older than 26. The launcher moves to a newer Node when a terminal is about to be drawn, and did not know plain `adiff` now draws one. An unexpected failure also says what went wrong rather than nothing.

## 0.1.0-alpha.63

- Selecting lines now shows `y copy` in the footer. adiff holds the mouse while a review is open, so your usual copy shortcut has no terminal selection to act on, and the key that does work was named nowhere you would look.

## 0.1.0-alpha.62

- Panning right reaches the end of a long line. The last few columns sat under the line numbers and the diff sign, and no amount of panning could bring them out, so a wide line always stopped short of wherever it really ended.

## 0.1.0-alpha.61

- Scrolling reaches the end of a file whose comments fill the screen. The wheel counted lines of code and a long answer is one line of code however tall it is drawn, so anything below it was out of reach. Opening a comment from the panel also leaves the panel where you left it.

## 0.1.0-alpha.60

- Typing `adiff` opens the review on the repository you are standing in, rather than printing the help you have already read. Piped output and agents still get the help, so nothing that reads adiff's answers is left waiting on a terminal.

## 0.1.0-alpha.59

- An answer stays unread until you open it, and the count survives reloading the branch. Keys work on a keyboard that is not English: a binding matches the key the letter sits on. Bug reports carry the last twenty moves, and `ctrl+t` sends only the words you typed.

## 0.1.0-alpha.58

- Syntax colour is read from the whole file, so it is right wherever a hunk starts. `}` and `{` step between runs of changed lines and land on the change itself. Opening a comment from the review panel brings the diff to it, or says when that line is not in the diff.

## 0.1.0-alpha.57

- Installing without naming a tag gets the newest version. The release moves the `latest` tag itself now, so nobody has to do it by hand. Publishing the GitHub release retries as well, so a version arrives with its binaries and its Homebrew formula behind it.

## 0.1.0-alpha.56

- A branch stacked on another shows only the work it adds. adiff takes the base to be the branch yours was started from, and `branch list` shows it on each row. Override it with `--base <ref>`, keep one with `adiff base set`, or go back to detection with `adiff base clear`.

## 0.1.0-alpha.55

- The review screen says which pane you are in. Each pane has its own border and the focused one is lit in the accent colour, so exactly one border is bright at a time. `tab` walks the panes left to right, the way they are drawn, and `shift+tab` walks back.

## 0.1.0-alpha.54

- A review follows its branch rather than the folder it was read in. Rename a worktree, or check the same branch out somewhere else, and your comments come with it. Anything written before this is picked up the first time you open the branch.

- A comment the agent collected but never answered is no longer lost. An answer is what retires a comment now, so a dropped one comes back on the next take and keeps coming back until it is answered. The branch list counts what the agent still owes you.

## 0.1.0-alpha.53

- `}` and `{` say when there is nothing further to jump to instead of swallowing the keystroke. The review panel can settle or remove a comment the diff cannot show you. And `… N more` counts what is actually below you rather than promising files that are not there.

## 0.1.0-alpha.52

- Pasting into a comment works. Text lands at the caret in one move, so quoting a stack trace or an error message no longer means retyping it. Line breaks survive in a draft and become spaces in the palette, and anything that could disturb the screen is stripped.

## 0.1.0-alpha.51

- The file list stops ending without saying so. It reserved a row for `… N more` whether or not one was needed, and that row paid for the pane's padding instead, so the count was clipped and the list just stopped. `h` now closes the folder the cursor's file is in and then walks outward one folder per press, with `l` opening them again from the outside in, so a deep tree can be folded down to something that fits.

## 0.1.0-alpha.50

- `adiff upgrade` says the command it ran and the version it landed on, and stops there. It used to open with which package manager installed the build, which registry tag mattered and what it was about to do, which is four paragraphs standing between you and the one fact you asked for. Upgrading now also rewrites the adiff skill wherever it is already installed, so an agent is not left reading last month's instructions; `adiff skill refresh` does that on its own, and neither installs a skill that was not already there.

## 0.1.0-alpha.49

- `z` gives the diff the whole window: it clears the review panel as well as the file list, and pressing it again brings back whatever was there before. The key that hides the panel on its own, `a`, is named in the footer instead of only in the sheet of keys.

## 0.1.0-alpha.48

- `review open` and `review pane` take `--branch`, so an agent handing over a review can name the branch and land the reviewer on its diff rather than on the worktree list. `F` shows the whole file the change sits in and `F` again gives the diff back, returning to whatever context width you had chosen.

- A wide terminal now carries the whole review beside the diff: what you have staged, what the agent already has, and what it has answered, in one panel you can walk with `tab` and open with `enter`. When an answer lands while you are reading, the panel names the comment it answers instead of only counting it, so you can tell whether pulling is worth doing before you press `r`.

- The wheel scrolls the sheet of keys you are looking at rather than the diff behind it. Reading the branch again with `r` keeps the lines you were looking at where they were, instead of moving them to an edge of the pane.

- Writing a comment has a caret: `left` and `right` move it, `alt` with either moves a word, `home` and `end` reach the ends of the line, and typing, `backspace` and `delete` all act where it stands, so fixing a typo near the start of a sentence no longer costs the rest of it.

## 0.1.0-alpha.47

- `adiff upgrade` upgrades. It runs the command for the install it found instead of printing it, shows the package manager working, and ends by naming the version you now have. `--check` reports without running, `--run` still works and does nothing, and a route adiff cannot do for you, a downloaded binary or a checkout, explains why and exits 1.

## 0.1.0-alpha.46

- Make the pull request reachable: p opens it from the review as well as the worktree list, the footer names the key where there is one to open, the review header says which state it is in, and a list that could not ask says so instead of looking like nobody has a pull request.

## 0.1.0-alpha.45

- Use the room a wide terminal has: panels keep a whole command title and a whole match, a tall screen lists more keys, and a long worktree name is read to its end.

## 0.1.0-alpha.44

- A file buried deep in a nested tree can be read: the file list keeps both ends of a name that does not fit, so two files whose names end the same way no longer draw as one row, and the header names the file you are on instead of letting the path run off the edge of the terminal.

## 0.1.0-alpha.43

- Build the Linux release binaries again. The terminal library ships one native package per platform and libc, and pnpm skips the musl ones on a glibc runner, so the compiler could not find the musl library it still has to bundle and both Linux builds stopped there. Installs now take both libc flavours, and every pull request compiles all four binaries and checks they answer with no runtime on PATH, so a broken binary shows up before a release does. The release also tracks the newest Bun rather than a pinned one.

## 0.1.0-alpha.42

- `--help` works on every command and every noun, the top-level list is grouped by what you are trying to do, a mistyped command names the one you meant, and a missing option says which command wanted it.

- Renames on the merits, now that nothing depends on the old names: `comment threads` is `comment list`, `comment add` is `comment send`, `review submit` is `review send`, `file vouch` is `file review`, and `--asks` is `--question`. `comment drop` is gone, folded into `comment remove`. Every command that acts on a review now takes either `--worktree`, or `--repo` with `--branch`.

## 0.1.0-alpha.41

- Build the release binaries with a version of Bun that exists. The workflow asked for 1.4.0, which was never published, so every binary download answered 404. No release since the workflow landed has carried binaries or updated the Homebrew formula.

## 0.1.0-alpha.40

- `adiff upgrade` answers in plain english, starting with what happened: already the newest build, a newer one is out, or the registry never answered. `--json` gives the envelope back to a caller.

## 0.1.0-alpha.39

- `adiff upgrade` works out how this copy was installed and names the one command that updates it, and the terminal mentions a newer version once in the footer without ever checking on a command's path.

## 0.1.0-alpha.38

- adiff --version answers from a version built into the bundle rather than a package.json found beside it, and a Bun runtime opens the terminal itself instead of going looking for a Node it does not need.

## 0.1.0-alpha.37

- The footer carries the keys a review is made of, and ? lists every key the screen answers to.

## 0.1.0-alpha.36

- A review belongs to the branch it describes, the worktree list names the repository it opened and marks where you are, and the pull request opens from the list.

## 0.1.0-alpha.35

- A comment can be removed from the review and restored, and the record keeps it either way.

## 0.1.0-alpha.34

- A file name too long for the tree keeps its end, where the extension and the distinguishing word live.

## 0.1.0-alpha.33

- The store reports a damaged file instead of failing unexpectedly.

## 0.1.0-alpha.32

- The skill publishes a reading order on request, and tells the reviewer how to open the review.

## 0.1.0-alpha.31

- Coverage counts the changed lines a layer claims, not the hunks a span touches.

## 0.1.0-alpha.30

- The palette keeps a command's name clear of its category.

## 0.1.0-alpha.29

- First contact teaches the loop, an empty collection says what to do next, and a worktree error explains the path.

## 0.1.0-alpha.28

- An agent can open the review in a split pane beside the conversation.

## 0.1.0-alpha.27

- adiff init writes the review loop into a repository's agent instructions.

## 0.1.0-alpha.26

- A branch with no files left to read says so.

## 0.1.0-alpha.25

- The terminal names the key that sends a review, and counts what is waiting.

- The repository's own working tree is reviewable and marked here.

## 0.1.0-alpha.24

- A selection can be copied, or searched for across the branch's worktree with the matches listed and peeked at.

## 0.1.0-alpha.23

- A pinned scope wider than the pane can be panned into view, and the command palette opens over the review list.

## 0.1.0-alpha.22

- A selection reaching over hidden lines reports the range it will actually comment on.

- Composing on a row that carries no line says so instead of opening a panel that cannot send.

- The stale mark on the layer rail reads in full at any width.

## 0.1.0-alpha.21

- The store answers with the settings effect directly.

## 0.1.0-alpha.20

- Homebrew tracks each release.

## 0.1.0-alpha.19

- The house style lives in the linter, and a thread can be settled and folded from the terminal.

## 0.1.0-alpha.18

- The cursor stops on a thread so it can be settled directly, and a settled thread folds to one row.

## 0.1.0-alpha.17

- Say when an agent answers, settle a thread with d, and hold the comments still while the code pans.

## 0.1.0-alpha.16

- r reads the worktree list again, and notices reach the home screen.

## 0.1.0-alpha.15

- Pan the diff sideways to read past the right edge.

- The footer keeps the way out visible on a narrow terminal.

- Wrapping keeps every character and is remembered between sessions.

## 0.1.0-alpha.14

- V selects the change under the cursor, o grows a selection from its other end, and g and G reach the ends of the worktree list.

- w wraps long lines in the diff, and the cursor gutter stops at the last line.

## 0.1.0-alpha.13

- Reword or withdraw a staged comment, and see when a thread describes an older commit.

## 0.1.0-alpha.12

- An agent can answer a comment, and a reviewer can settle the thread.

## 0.1.0-alpha.11

- r reads the branch again, so the agent's newest work appears without leaving the review.

## 0.1.0-alpha.10

- The rail shows a layer's prose block by block, each above the file it introduces.

- layers show says a stale layer set needs a new revision.

## 0.1.0-alpha.9

- A seeded layer covers two files, so the demo shows what a layer spanning files looks like.

## 0.1.0-alpha.8

- The simulator seeds layers, so a demo run shows them.

- The worktree list says whether a branch already has a pull request.

## 0.1.0-alpha.7

- A layer's prose reads in the diff, above the code it introduces.

## 0.1.0-alpha.6

- The diff holds still when a trackpad gesture drifts sideways.

- The reading order an agent writes is called layers. adiff layers set and adiff layers show replace the story verbs, and the JSON carries layers where it carried steps.

- A layer lists the files it covers, and the footer says how to switch between layers and files.

## 0.1.0-alpha.5

- Wheel bursts move the diff once a frame, the worktree list shows which branches carry a reading order, and a story the branch has moved past says so.

- Scrolling with a trackpad settles as soon as your fingers stop.

## 0.1.0-alpha.4

- Open the lines a diff leaves out one gap at a time with l, and put them away with h.

## 0.1.0-alpha.3

- The comment panel grows to fit what you write, so a long line wraps inside it and a new line is always visible.

- Commands run on Node 22 and up, and opening the terminal finds a Node 26 on your machine.

- The review sidebar lets you open a story step to read the prose behind it, and wraps long step titles instead of cutting them off.

## 0.1.0-alpha.2

- Ship the CLI as a bundled JavaScript file so a global install runs, and starts in about half the time.

## 0.1.0-alpha.1

- Simulation data reads like a real product, and the README is written for a first-time reader.

## 0.1.0-alpha.0

- Mark files reviewed from the terminal, with progress in the header and the tree.

- Fix the render crash on large diffs; the terminal now owns scrolling. Expandable context, and simulator variants.

- The pinned scope lines up with the code it names.

- Review what is staged before sending it, and send the batch from the terminal.

- Every letter is typeable in a comment, and commented lines are marked in the gutter.

- Navigate a long diff: g/G, half-page scroll, and hunk jumps.

- A coherent theme: fewer hues, more contrast levels, semantic names.

- Footer chips with key glyphs, a selection readout, and messages that expire.

- Separate panes with a rule, switch focus with tab, and zoom the diff.

- Sticky scope: the whole enclosing chain, read from the file rather than the diff.

- Compose shows the code being commented on, takes multiple lines, and can stage.

- Pin the right scope, align the sign column and the tree, and say when lines are hidden.

- Review a diff by the argument instead of the filesystem. An agent writes a story over its own
  worktree with `adiff story set`, and the review terminal lists its numbered steps in place of the
  file tree, scoping the diff to the step you are on. adiff computes coverage itself, so the hunks no
  step claims are reported by `adiff story show` and shown to the reviewer under "not in any step".

- Own the diff rendering: one parse per file, no highlight flash on scroll.

- First alpha of the review terminal and the agent hand-over.

- The pinned scope keeps its syntax highlighting; the simulator ships with comments already on it.

- File tree navigation, and GitHub-style review batching with comment stage / review submit.

- The branch list shows which branches have work waiting, and refreshes when you return to it.

- Simulate large branches, and keep the file list usable at that size.

- Per-directory tree folding, with crowded directories closed on open.

- Mouse wheel scrolling, drag selection, and a file tree that reads like the prototype's.

- ctrl+b writes a bug report with the surrounding context and copies it to the clipboard.

- Command palette and sticky scope in the review terminal.

- Agent-readable command surface: noun-verb commands, compact JSON, failures on stderr with actionable exit codes, --fields projection, and describe.
