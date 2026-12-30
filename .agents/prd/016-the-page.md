# PRD-016 — The page: the review in a browser

> The page shows a branch's review in a browser by asking one long-lived `adiff serve`, and draws
> only what adiff answers.

- **Status:** `accepted`
- **Owner:** TBD
- **Last updated:** 2026-12-15

## Problem Statement

A reviewer reads some branches in the terminal and some in a browser, on a laptop or on a phone.
The browser page lived in a repository of its own. A change to an answer of `adiff serve` and the
change to the page that reads it shipped apart, so the page could run against an adiff that no
longer answered what it drew, and nobody could review the two halves as one change.

The page also grew up on one machine. Its address, its start command and the prompt it hands an
agent all assumed that machine's setup.

## Solution

The page lives in this repository, in `web/`, and a change to a `serve` answer lands with the change
to the page that reads it. The page is a [second client](CONTEXT.md#second-client) as
[PRD 014](014-a-second-client.md) describes one: it starts `adiff serve` once, asks it every
question, and watches each open review through it.

adiff owns every number, state, order and rule of a review. The page draws adiff's answers and
shows a reviewer's own write before adiff's answer to it arrives. When the two disagree, adiff's
answer replaces what the page showed.

The page runs for anybody who has adiff. It serves `http://localhost:4317` unless told another
port, it refuses an adiff too old to answer what it draws and names the version it needs, and
everything it tells an agent to run is an adiff command.

## User Stories

1. As a `reviewer`, I want to open a worktree's review from a link, so that an agent can hand me
   its work in the browser.
2. As a `reviewer`, I want the page to redraw when a comment, an answer or a mark changes, so that
   the page and the terminal show one review.
3. As a `reviewer` with an old adiff, I want the page to name the adiff it found and the version it
   needs, so that I know what to upgrade.
4. As a `reviewer`, I want a mark I set to show at once and to roll back with a line saying what
   did not happen, so that the page never shows a state adiff refused.
5. As a `reviewer` whose `serve` stopped, I want the page to keep answering, so that a crash costs
   speed and not the review.
6. As an `operator`, I want the page on a fixed local port that I can change, so that it runs with
   or without a local proxy in front of it.
7. As a `contributor`, I want a change to a `serve` answer and to the page in one pull request, so
   that I review the contract and its reader together.

## Implementation Decisions

### Owns

- How the page uses `adiff serve`: the requests it sends, the events it acts on, the errors it
  shows and what it does when `serve` is gone.
- The oldest adiff the page runs, and the refusal for an older one.
- The page's address, and the link that opens a review.
- Which repositories a link may name.
- The rule that the page draws answers and never works one out.
- `adiff web`: starting the page that ships with adiff.

### Does not own

- What `serve` and each command answer: [PRD 014](014-a-second-client.md) and
  [PRD 007](007-command-surface.md).
- Filing, taking and answering comments: [PRD 004](004-comment-delivery.md).
- How the page looks and which keys it answers: `web/AGENTS.md` and `web/DESIGN.md`.

### Public contract

- **The page starts one `adiff serve` and keeps it for as long as the page's server runs.**
  `ADIFF_BIN` names the adiff to start, split on spaces, and defaults to `adiff`. Every git the
  page or its adiff runs gets `GIT_OPTIONAL_LOCKS=0`, so reading never holds a lock an agent's
  commit needs.
- **A question is one request line, `{"id": <number>, "args": [...]}`.** The page gives each
  request its own number and matches the answer by it, since answers come back as they finish. The
  answer line is `{"id", "exit", "answer"}`, and `answer` is the envelope the command prints when
  run alone.
- **A watch is `{"id": <number>, "watch": ["--repo", …, "--branch", …]}`.** The page keeps one
  watch per open review and acts on each `{"id", "event": "changed", "what": [...]}`. It reads
  again only the answers `what` names: `comments` reads the comments, `state` the progress and the
  comments, `layers` the layers. `watch` moves only the line saying who is listening. `other` reads
  drafts, remarks and the pull request. A read that changes nothing tells the page nothing: adiff
  rewrites a snapshot in the store only when its bytes differ from the ones on disk, so a page reading
  the remarks again is not told to read them a third time. The page ends a watch with
  `{"id", "unwatch": true}`.
  It ends it as soon as the browser lets the review go, by closing, reloading or dropping the
  stream, and writes nothing to that stream after, so a page left open for a day holds one watch
  per open review and no more. A review tab hidden for 10 seconds lets its stream go and opens it
  again when it is shown, so tabs left in the background hold none of the browser's six connections
  to the page.
- **`serve` does not report a commit, so the page checks the branch head itself** every two
  seconds, and the base when the link names one, and watches the worktree's files, and reads the
  diff again when any of them moved. Each check is a git that runs without holding the page's
  server.
- **The open page checks the commits it was read at.** When it is shown again, and every 30 seconds
  while shown, it asks git for the branch head and the merge base. When either differs from the
  ones the outline on screen was read at, it reads the whole review again, so a move the stream
  missed reaches the reviewer anyway.
- **Reloading a review that nothing changed in reads nothing again.** A fresh ask for the outline
  is answered from the one the server holds while adiff's files, the worktree, the branch head, the
  layers' refs and the merge base are all as they were when it was read.
- **A file never shows rows of another version quietly.** While the rows on screen are of an older
  version than the review's, the file's header says "Reading the new version…", and the page asks
  for the new rows again with a growing wait until they come. After three failed reads the header
  says the new version did not read.
- **Start a private question with `@agent` on somebody else's pull request.** The regular comment
  box on desktop and phone hints at the prefix. A leading `@agent` sends the question to the agent
  without the prefix. The prefix alone cannot send. Other notes stay drafts for the author.
  The prefix stays with the text through redraws and retries. On the reviewer's own branch and
  in replies, `@agent` stays part of the text.

- **A file's new rows keep the reader's place.** When a file's rows change under the reader (an
  agent's edit, a commit, more context, an opened fold) or its lines wrap, the row at the top of
  the diff stays where it was on screen, in Safari too, which keeps no scroll anchor of its own.
- **Wrapped lines fit the diff's width.** With wrap on, at any width, a line wraps where the
  gutter ends and a word longer than the line breaks anywhere, so no row scrolls sideways.
- **A refusal reaches the reviewer in adiff's words.** An answer with `ok: false` carries
  `error.type` and `error.suggestion`. The page shows the suggestion, or the type when there is
  none. A write that is refused rolls back what the page showed for it.
- **The page refuses an adiff older than the one it was written against.** It reads
  `adiff --version` once. For an older adiff every question is answered with `AdiffTooOld`, whose
  text names the path of the adiff found, its version and the version the page needs. The page
  reads the version again every 30 seconds while it refuses, so an upgrade takes effect without a
  restart. An adiff whose version cannot be read is asked anyway.
- **Without `serve`, the page asks one adiff per question.** When `serve` exits or cannot start,
  every waiting question is asked again that way, and the page tries `serve` again after 30
  seconds. A command `serve` refuses with `NotServed` or `UnknownCommand` is asked the same way.
  With no watch, the page compares the review every four seconds and then reads every answer.
- **The page serves `http://localhost:4317`.** `PORT`, or `--port` on its start command, names
  another port. Nothing in the page names a host: its links are relative, and its check that a
  write comes from its own origin compares the request's `Host` header.
- **`adiff web` starts the page that ships with this adiff and prints its address**, one line,
  `http://localhost:4317`, once the page listens there. It then runs until it is interrupted, which
  stops the page and exits 0, or until the page stops by itself, which exits with the page's code. `--json` prints `{"ok": true, "page": {"url",
  "port"}}` in place of the line. Nothing but the address reaches stdout.
- **After `adiff upgrade` installs a build, the running page serves the new build.**
  The server keeps its address and environment, including any explicit `ADIFF_BIN` and
  `ADIFF_WEB_RUNS`. The original `adiff web` command still stops the page on interrupt and
  prints its address only once.
- **`PORT` names the port `adiff web` serves, and 4317 is the default.** A proxy that sets `PORT`
  for the command it runs therefore works with no option. A `PORT` that is not a whole number from
  1 to 65535 is refused with `BadOption` before anything starts.
- **The page `adiff web` starts listens on 127.0.0.1** unless `HOST` names another address.
- **The page it starts asks the adiff that started it.** `adiff web` sets `ADIFF_BIN` to itself
  unless the operator set one, so the page and the adiff it reads are one version. It sets
  `ADIFF_WEB_RUNS` to `web/runs` under the store root unless the operator set one.
- **The Homebrew install carries the page.** The formula installs the compiled binary in `bin` and
  the built page in `libexec/web`, and depends on Node, which runs the page's server. `adiff web`
  looks for the page in `dist/web` beside its own module, then in `web/.output` of a checkout, then
  in `../libexec/web` beside the real path of its executable, and starts the first it finds.
- **An adiff with no page beside it refuses with `PageNotShipped`**, exit 1, and its suggestion
  names the Homebrew install that carries one. A release binary unpacked by hand has no page beside
  it, so it refuses this way.
- **A page that stops before it listens is refused with `PageStopped`**, exit 1, carrying the
  port and the last line the page wrote.
- **A port another program already listens on is refused with `PageStopped` before the page
  starts**, and `said` reads `Port <n> is already in use.` The address is printed only for a page
  this adiff started.
- **`ADIFF_WEB_DIR` names the folder of a built page to start**, in place of the one beside adiff.
  It exists for tests and for running a page built from a checkout.
- **`serve` refuses `web`** with `NotServed`, as it refuses every command that does not answer once.
- **`ADIFF_WEB_URL` is the address an agent hands a reviewer**, read by the `adiff-web` skill and
  defaulting to `http://localhost:4317`. An operator who puts a proxy in front of the page sets it
  to the proxy's address.
- **`/review?worktree=<path>` opens a review**, and so does `/review?repo=<path>&branch=<name>`.
  Each takes `&base=<ref>`, and `/` with the same query redirects there. `/` with no query says
  to run `adiff web` in a worktree and open the address it prints, and so does a link whose
  `worktree` and `repo` are empty. A path that does not exist, is not in a git repository or is on
  no branch is refused in words that name the path, never in git's.
- **A review's link stays its address while a phone walks it.** On a phone each screen and each
  sheet is a history entry under the same link, so back and forward step through the review and a
  copied link still opens it at the start.
- **A base in the link is the base of every call that reads lines.** The page passes it to
  `patch show`, `review progress`, `comment list`, `comment send` and `draft add`, so a comment
  goes on the diff the reviewer sees. A base such as `HEAD~3` counts back from the branch, in its
  worktree, as adiff and the page's own git both read it. Calls that find a comment by its id
  (reply, settle, reopen, remove, read) take no base.
- **A link may only name a repository under `REVIEW_REPO_ROOTS`**, a colon-separated list that
  defaults to the home directory. The page runs git and adiff wherever a link points, so a path
  outside the list is refused, naming the list.
- **Every write is optimistic.** A comment, a reply, a mark or a settle shows at once, then the
  page replaces it with adiff's answer. When adiff refuses a write, the page takes it back and
  says why in a reviewer's words, not in the advice adiff gives an agent: a file that left the
  diff, lines no longer in it, a base adiff cannot find, a comment that is gone. The box a
  comment or a reply was typed in keeps its text until `comment send` or `comment reply` answers,
  and keeps it when adiff turns the write down, so nothing typed is lost. A new comment's box and a
  reply's box close as the comment or reply shows, and open again with the text when adiff turns it
  down. On a phone, what adiff
  turned down shows on whichever screen is open.
- **The page names a layer by its address.** A mark in one layer sends `file review --layer` the
  layer's `address` from `layers show` (`3`, or `2.2` for a sublayer), never its place in the list.
  Every layer number the page shows is an address too, read as `layers[n - 1].address` where an
  answer gives a position, and a ticket's counts are the ones `tickets` gives
  ([PRD 006](006-narrative-review.md)).
- **A stacked layer reads its own diff.** For a layer `layers show` gives a range (`ref`, `parent`,
  `at`, `from`), the page asks `patch show --layer <address> --context all` when the rail opens it,
  draws its files and rows from that answer, and keeps the answer by `from` and `at`, so a ref that
  moves and is set again reads anew. A comment written there is sent with `comment send --layer`,
  drawn at its `layerLines` from `comment list`, and a mark is `file review --layer` with the
  layer's blob. A note held for the author there is `draft add --layer`, marked at its `layerLines`
  from `draft list`. In the layers rail of a stack the header's "N of M reviewed" draws
  `review progress`'s `stack`, `read` of `total`; files mode draws `reviewed` of `total`. Files
  mode asks `patch show` without `--layer` as before. A file a layer's `partly` lists is partly
  read: its row in the rail says how many of its blocks are new, `total` less `read`, and its
  rows on the `lines` `partly` names draw at lower opacity, keeping their syntax colours and wash,
  so a block that moved still reads as code. A switch in the file header and `Q` turn that off per
  viewer, so the diff reads as it would on a forge. `layers show` is read again
  after every mark, so the cached diff never has to change for them. A layer's `since` lists its
  files read before, which open on `patch since --layer` as a branch's file opens on `patch since`,
  and whose tooltip says when their `changes` are only imports and renames. Over such a file the
  since bar and its switch sit under the layer's range bar; a file `partly` also lists opens on its
  full diff, which its new-block count is about, and the switch turns it to the change since. When
  every change since the version read is an import or a rename, its row says `imports` or
  `renamed` in place of `3 new`, as the terminal's rail does, and it opens on the change since,
  which shows only those: a stack rebuilt with a name changed throughout opened every such file on
  its whole diff.
  The switch, and `r`, keep the viewer's choice: once picked, every file changed since review opens
  on that view, in every review, until picked again.
  The diff reads the open file in a layer that holds it: the rail's when it does, else the first
  that does, else the branch's diff, so a cursor on another layer's title, or a file a rewrite moved
  to another layer, never leaves the diff waiting on rows that layer does not have.
  `moved` and `stackEnd` from `layers show` reach the reviewer as the rail's notice
  ([PRD 017](017-a-stack-in-one-review.md)).
- **One sheet holds the settings and the keys.** `,` opens it on the review's settings and `?` on
  its keys, as the terminal's `,` opens its preferences. It lists only what the page honours, each
  with its key, and a search finds settings and keys together. The preferences stay the page's own,
  kept per viewer in the browser except for Appearance.
- **The reviewer and the agent share Appearance.** In Settings → Appearance the reviewer can
  choose Warm, Black, Light or any bundled Shiki theme. Both theme menus offer search, light and
  dark groups, colour samples and the current choice. Hover or arrow keys preview a choice
  without saving. Escape cancels the preview. Click or Enter saves the choice.
  Syntax follows the interface unless the reviewer picks a separate theme. Each theme remembers
  its own colours, including the diff, syntax and comment marks. Syntax uses the theme’s italics
  for each kind of token. The reviewer can change and reset each style independently. The interface and code have separate fonts and sizes. Code weight, line height, spacing
  and corner radius apply across themes. A sample diff shows changes as the reviewer makes them.
  Both font pickers search the available families and show each name in its typeface, the default
  and the current choice. A reviewer can also enter a family the page did not find.
  The page and `adiff theme` read and change one theme in the store. A change on either side reaches
  open pages without a reload. A browser with saved choices seeds an empty store once. An explicit
  reset wins over older browser choices. The reviewer can reset one field or all of Appearance
  without losing review settings. A page with an older adiff keeps its browser choices.
- **Search reads only the files the branch changes.** The page asks `branch search --changed`, so
  every match it lists opens a file of the review, at the matched line.
- **A request the browser closes is not a server error.** The page answers it with nothing and
  logs nothing, whether the browser navigated, reloaded or ended a page load or a server call.
- **A headless agent does not wait on its shell.** It starts in an interactive shell for the
  reviewer's aliases and `PATH`, with no input, and with `DISABLE_AUTO_UPDATE` and
  `DISABLE_UPDATE_PROMPT` set, so oh-my-zsh does not ask to update unless the reviewer's own
  `zstyle ':omz:update' mode` overrides them.
- **The prompt the page gives an agent names adiff commands only**: `comment take`, `comment take
  --wait`, `comment answer` and `comment list`.

### Deferred decisions

| Decision | Trigger |
| --- | --- |
| Reading who is listening through a command. Today the page reads `watch.json` and `state.json` in the store to say whether an agent is listening and how many comments it took. | A `serve` answer that says who is listening |
| Tests that drive the page | The first defect in the page that its typecheck and lint both passed |
| Carrying the page inside the compiled binary itself, for an install with no Node | A reviewer who wants the page from a release binary with no Homebrew and no Node |

## Testing Decisions

`serve` is observed at the command boundary in [PRD 008](008-tests-and-drivers.md), through the
`app` sub-driver, and [PRD 014](014-a-second-client.md) names that coverage: an answer is the
envelope the command prints alone, a refusal carries its exit code, a watched review reports a
change, and a line that is not a request is answered.

`adiff web` is observed at the same boundary, through the `app` sub-driver, against a stand-in
page named by `ADIFF_WEB_DIR`: adiff prints the address and the page answers there; `PORT` moves
the address; an adiff with no page refuses with `PageNotShipped`; a page that stops before it
listens refuses with `PageStopped`, and so does a port another program holds. CI also starts the real built page through `adiff web` and
asks it for a review.

The page has no tests of its own. CI runs its typecheck, its lint, its format check and its build
on every pull request, so a `serve` answer that changes shape under a typed reader fails there.

## Out of Scope

- A hosted or shared page. The page serves the machine it runs on.
- Signing in. Whoever can reach the port can read and write every review under
  `REVIEW_REPO_ROOTS`, so the page listens on localhost unless the operator says otherwise.

## Further Notes

**Why the page sits beside the binary rather than inside it.** The built page is a Node server, its
static files and one traced dependency: about 770 files and 8.4 MB before compression. A binary
made by `bun build --compile` embeds a file only when the entry imports it, and the page's server
reads its own files from disk and has never been run on Bun. So the release builds the page once,
attaches it as `adiff-page.tar.gz`, and the formula unpacks it into `libexec/web` and brings Node
with it. CI lays a compiled binary out the same way and asks the page it starts for a review.

The page and the terminal are two toolchains in one repository.
[ADR-009](../adr/ADR-009-the-page-lives-in-this-repository.md) records why.
