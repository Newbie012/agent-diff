---
name: adiff
description: Pick up review comments left on this worktree's diff in the adiff terminal, act on them, and answer them by id. Use when the user says they left comments, asks you to check adiff, asks you to watch for review feedback, or asks you to hand work over for review.
---

# adiff

A human is reviewing your work in the adiff terminal. When they select lines and comment, the
comment is filed against this worktree. This skill is how you collect those comments.

## Collect what is waiting

```bash
adiff comment take --worktree .
```

Returns one JSON line:

```json
{"ok":true,"comments":[{"at":"2026-07-30T09:12:04.881Z","head":"8e67f663","file":"src/api.ts","side":"new","start":4,"end":5,"snippet":"  const third = 3\n  return first + second + third","body":"third is unused outside this sum"}]}
```

Each comment carries the code it is about. `snippet` is the exact text the reviewer had selected,
`side` says whether the line numbers are in the new file (`new`) or the version being replaced
(`old`), and `head` is the commit the diff was read at.

A comment on code one of your layers explains carries `layer`, that layer's title as your latest
revision has it. The code the layer describes is about to change under your hands, so the layers go
stale the moment you act on the comment: write a new revision with `adiff layers set` before you
answer, and say in the answer that you did. `layerAddress` is where that layer sits in your
document: `3` for the third layer, `2.2` for the second sublayer of layer 2. A comment on a
sublayer's code also carries `ticket`, the title of the layer that holds it.

A comment keeps coming back until it is answered. A second plain `take` returns it again, so answer
what you take. Settling or removing it also retires it: those are the reviewer saying they no longer
need one.

## A remark is context, a comment is work

`adiff remark list --repo . --branch <branch>` reads the remarks left on the branch's pull request.
They are not yours to act on. A remark is somebody's point about the code, and the reviewer decides
what happens to it: accepting one writes a comment, and that comment is what reaches you through
`comment take`. Read remarks when the reviewer asks you to, or to understand a comment that answers
one. Never act on a remark that has not been accepted, and never accept one yourself.

## Wait for the next one

Start a session with a plain take, which collects everything still owed an answer:

```bash
adiff comment take --worktree .
```

Then listen for what comes next:

```bash
adiff comment take --worktree . --wait 6900
```

A wait hands back only comments this review has not handed you before: a new comment, a reply to
one of your answers, or a comment the reviewer reopened or restored. Comments you already took
and are still working on never end the wait, so it wakes you only for something new. It blocks until
such a comment arrives or the timeout in seconds elapses, then returns the same envelope.

Do not pass `--new`. Every wait already hands over only new comments; beside `--wait` the option
changes nothing, and on a take with no `--wait` it is refused with exit 2.

An empty `comments` array with no `replaced` field means only that the wait ran out. It is not an
error and not news: run the same wait again and say nothing to the user about it.

Run it in the background, never in the foreground. In Claude Code that is the Bash tool with
`run_in_background` and a `timeout` of 7200000. 6900 seconds keeps the wait under the harness's
two-hour limit on a background command, so it ends with an empty answer rather than being killed. A
foreground wait holds the turn, so you cannot do anything else and the person you are working with
cannot talk to you. Backgrounded, the harness brings you back the moment a comment lands.

Do not run it under a Monitor, do not re-arm a short wait on a timer, and do not schedule wakeups to
check on it. Each of those wakes you for nothing; the background wait already brings you back when a
comment arrives.

`--wait` takes a whole number of seconds from 1 to 86400. A value outside that is refused on
stderr with exit 2, because an instant empty answer would read exactly like a wait that expired:
if a wait comes back at once, you are not waiting.

Arm the wait as the first thing you do in a turn, before the work. A turn that is interrupted
half-way then still leaves a listener running, and a wait armed at the end of a turn is a wait that
often never gets armed.

adiff keeps one wait per worktree. Starting a wait ends the wait that was already listening there,
so arm one whenever you are unsure whether yours is still running. You never need to look for an old
wait or stop one first.

The wait that was ended returns at once with an empty `comments` array and `"replaced": true`:

```json
{"ok":true,"comments":[],"branch":"add-invitations","replaced":true,"hint":"…"}
```

`replaced` means a newer wait on this worktree is listening in its place. Leave the replaced wait
ended and say nothing to the user about it. Arming another one would only end the wait that took
over. An empty answer with no `replaced` field is a wait that ran out, and that one you do run again.

Re-arm it as soon as it returns comments or runs out, before you handle what it returned, and keep
it running while you work. A reviewer reads at their own pace, so comments arrive minutes apart, and the whole point is
that they reach you as events rather than by you asking. When you finish a piece of work, say you are
still listening.

A backgrounded wait that is killed rather than expiring is not the reviewer going quiet, and not a
reason to stop listening. A kill loses nothing: taking is what records a comment as handed over, so a
comment that arrived after the kill is still new to the next wait. Arm a new one.

## When adiff is connected as an MCP server

Your client may list adiff's tools: `comment_take`, `comment_answer`, `comment_doing`,
`comment_list`, `layers_show`, `layers_set`, `layers_ask`, `review_progress`, `patch_show` and
`patch_since`. Each is the command of the same name. It takes the command's options as fields and
answers with the same JSON as structured content, so there is nothing to parse and nothing to trim
but `fields`. With no address a tool acts on the worktree the server started in. Prefer a tool to
the same command in a shell. Every other command in this skill is still a shell command.

No tool waits. `comment_take` is the plain take, which collects everything still owed an answer.

When the server was started with `--push` and your session loaded its channel, a new comment
arrives on its own as a `<channel source="adiff">` event. Its first line says how many comments it
carries, and the JSON under it holds them in the shape `comment take` answers. The event is the
hand-over, so act on each comment and answer it by its id. What changes for you:

- Run no background wait. The server is listening for this worktree, and a wait you start takes
  the listening away from it.
- Start the session with one `comment_take`, as you would with a plain take.
- If the user says they left a comment and no event came, call `comment_take`. The session was
  probably started without the channel, so arm the background wait as described above.

## Answering a comment

Say what you did, against the comment you were handed:

```bash
adiff comment answer --worktree . --id <id> --body "Dropped it, and the import with it."
```

The id comes from `comment take`. The reviewer sees the answer under their own words the next time
they read the branch, so this is how they learn a point was addressed rather than ignored.

Answer when the change alone does not carry the reasoning: what you did instead of what was asked,
what you found while doing it, or why the comment does not apply. A comment that asked a question
deserves an answer even when nothing changed.

Add `--question` when you need the reviewer to decide before you continue:

```bash
adiff comment answer --worktree . --id <id> --question --body "Drop it, or keep it and map the error?"
```

That marks the thread as waiting on them rather than on you. Do not use it to check in; use it when
the work genuinely stops without an answer.

When the answers you expect are few and short, offer them with `--choice`, two to four times. The
reviewer can pick one instead of typing it, and it reaches you as an ordinary reply carrying those
words. `--choice` marks the answer a question on its own:

```bash
adiff comment answer --worktree . --id <id> --body "Drop it, or keep it and map the error?" --choice "Drop it" --choice "Keep it and map the error"
```

## Say what you are doing on a comment

A comment that takes more than a minute looks to the reviewer exactly like one you dropped. After
you take it, say in one short line what you are doing on it, and say it again when that changes:

```bash
adiff comment doing --worktree . --id <id> --body "Editing driver.ts"
```

The reviewer sees the latest line on the comment. Your answer clears it, so there is nothing to
take back when you finish. Keep it to what you are doing now, not a plan. Without `--body` the line
reads "Working on it".

## When the reviewer writes back

A reviewer can reply to an answer, and the reply arrives through `comment take` like any other
comment — with an `id` of its own that you answer against, and a `thread` carrying what was said
before it, oldest first:

```json
{"body":"the imports","replyTo":"c1","thread":[{"voice":"reviewer","body":"why two of these"},{"voice":"agent","body":"which two did you mean"}]}
```

Read the thread before answering. A reply is usually short because it is the rest of a sentence you
already have: "the imports" only means something next to the question it answers. Answer it against
its own id, not the id of the comment that started the thread.

Settling a thread is the reviewer's to do, not yours. They raised the point, so they decide it is
closed.

## Acting on a comment

Read `snippet` before opening the file: the reviewer commented on the diff, and the file may have
moved on since. If `head` no longer matches `git rev-parse --short HEAD`, the change you are being
asked about may already be gone — say so rather than guessing at what they meant.

Answer the comment by doing the work, then say what you did with `adiff comment answer`, by id.
The reviewer is watching the diff, and the diff is read from the working tree, so an edit shows the
moment they read the branch again: no commit is needed for them to see it. Do not commit once per
comment. Commit when the work forms a change you would want as a commit anyway, and let one commit
answer as many comments as it addresses. When a comment is a question rather than a request, answer
it with `adiff comment answer` too; an answer written into a commit message never reaches the
reviewer's screen.

Handle every comment in the batch. The wait you re-armed does not hand them back, so a
comment you skip waits for your next plain take.

## Failure

Failures go to **stderr**, never stdout, so stdout is always safe to parse. The shape is
`{"ok":false,"error":{"type":"...","retriable":false,"suggestion":"..."}}`, and the exit code says
what kind of problem it is: `2` the request was malformed, `3` the branch or file does not exist,
`1` something unexpected.

Every command that acts on a review takes either `--worktree <path>` or `--repo <path>` with
`--branch <name>`. Standing anywhere inside the worktree you can leave both out, and the command
acts on that worktree.

An id can be given bare, as in `adiff comment answer <id> --body "…"`, and the first characters of
an id are enough when no other id starts the same way. A command takes one id, so run it once for
each comment.

Every answer is JSON already, so no command but `upgrade` takes `--json`. `--fields` narrows an
answer, and `--fields ok` narrows it to `{"ok":true}`.

`adiff describe` marks each command with an `audience`. A command marked `reviewer` speaks for the
person reviewing: settling, removing or sending a comment, marking a file reviewed, changing a
preference. Leave those to them unless they ask you to run one.

Read `suggestion` before doing anything else — it names the command that resolves the failure.
Retry only when `retriable` is true. `UnknownBranch` means this worktree is not one adiff knows
about, because the reviewer has not opened it; report that rather than looping.

## Handing work over

Finishing is not a reason to publish anything. Say the work is ready, put the review in front of
them if they asked for one, and say how to read it. That is the whole handover. A first reading order
is extra work you do on request, and it has its own section further down. A reading order that
already exists is different: keep it current before you say the work is ready, without being asked.

## Put the review in front of them

When someone asks you for a review, open it rather than describing how:

```bash
adiff review pane --repo <repo> --branch <branch>
```

It splits the pane they are already looking at, so their next move is to look right rather than to
type. The answer says what happened:

```json
{"ok":true,"opened":true,"pane":"tmux","command":"adiff review open --repo /work/api --branch add-invitations"}
```

In Harbor the review opens as a child terminal under yours instead of a split. `opened:false` means
nothing could be split, which is ordinary: a terminal without tmux, Zellij, WezTerm, kitty or Harbor
has nowhere to put a pane. The answer carries `command` either way, so quote that
line and let them run it.

Open a pane when a review was asked for. Finishing work is not a reason on its own, and taking over
someone's screen uninvited is worse than a line they have to copy.

## Tell the reviewer how to read it

Whether or not a pane opened, say what to do with it. Name the repository they should point at,
which is the repository the worktree belongs to:

> Open it with `adiff review open --repo <repo> --branch <branch>`, which lands on this branch's
> diff. The sidebar lists the files; `j` and `k` move down the diff, `]` and `[` walk between
> files, `}` and `{` jump to the next and previous change, `G` goes to the end. Select lines with
> `v`, write a comment with `c`, and send it with `ctrl+s`. Press `?` for the rest.

Fill the repository path and the branch in yourself, so nobody has to compose the command or find
the branch in a list. `--branch` takes the name `branch list` reports; without it the review opens
on the worktree list.

Say what you want looked at hardest, and where you are unsure. A reviewer who knows which part you
doubt spends their attention there. When the branch has no reading order, offer one rather than
writing one: if the change is long enough that the order matters, say you can publish one and let
them decide.

## Publishing a reading order, when you are asked for one

Write a first reading order only when the reviewer asks. A reading order is a real piece of work, it
can be wrong, and one nobody wanted spends their attention on your summary rather than on the code.
Once one exists, keeping it current is not a new ask: see the next section.

The ask often arrives as a comment. Pressing `L` in the review sends you one of these:

- "Please write a reading order for this branch with `adiff layers set` …" — there is none yet.
- "The reading order on this branch describes an older commit …" — read the diff again from
  scratch. Do not patch the old layers; line numbers have moved.
- "Please revise the reading order …" — there is one and the reviewer wants it different. Ask what
  is wrong with it if the comment does not say.

Answer it like any other comment when you are done.

When they do ask, write **layers**: an ordered set over the diff, each one a claim about a span of
code. The reviewer then walks the argument instead of the filesystem.

```bash
adiff layers set --worktree . --file - <<'JSON'
{
  "summary": "Team invitations, end to end",
  "layers": [
    {
      "title": "Add the invitation data model",
      "note": "The record every later layer leans on.\n- `expiresAt` is required; nothing reads a missing one\n- One open invitation per email, enforced by an index",
      "spans": [{ "path": "src/db/invites.ts", "start": 1, "end": 48 }]
    },
    {
      "title": "Add the invitation API",
      "spans": [
        { "path": "src/api/invites.ts", "start": 1, "end": 96 },
        { "path": "src/api/router.ts", "start": 12, "end": 14 }
      ]
    },
    {
      "title": "Build the invite & members UI",
      "spans": [{ "path": "src/ui/Members.tsx", "start": 1, "end": 210 }]
    }
  ]
}
JSON
```

### One ticket, several pull-request-sized parts

Write each layer the size of one pull request: something a reviewer reads in one sitting. A big
ticket needs several of those, and written flat they sit beside the layers of the next ticket with
nothing to say which belong together. So give the ticket one layer, and put its parts inside it as
**sublayers**:

```json
{
  "summary": "Team invitations end to end, then roles.",
  "layers": [
    { "title": "Shared plumbing", "spans": [{ "path": "src/mail/queue.ts", "start": 1, "end": 40 }] },
    {
      "title": "Team invitations",
      "note": "An owner invites a teammate by email, and the teammate joins from the link.",
      "layers": [
        { "title": "Invitation model and migration", "spans": [{ "path": "src/db/invites.ts", "start": 1, "end": 58 }] },
        { "title": "Send and resend the email", "spans": [{ "path": "src/mail/invite.ts", "start": 1, "end": 96 }] },
        { "title": "Accept flow in the web app", "spans": [{ "path": "src/ui/Accept.tsx", "start": 1, "end": 120 }] }
      ]
    },
    { "title": "Roles and permissions", "spans": [{ "path": "src/roles.ts", "start": 1, "end": 80 }] }
  ]
}
```

- A layer that holds sublayers has a title and a note, and `layers` where a plain layer has
  `spans`. Its code lives in its sublayers.
- It holds two or more sublayers. One part is a plain layer.
- A sublayer is a plain layer: title, note, spans or blocks. It holds no `layers` of its own.
- Use sublayers when one ticket has several parts that each stand as a pull request. A change that
  reads in one sitting stays a plain layer, and a branch of one ticket with three small layers
  stays flat.

The reviewer reads the sublayers in order as 2.1, 2.2, 2.3, and the layer above them is read when
all of them are. In the answer, `layers` lists what the reviewer reads, in order, each with its
`address`, and `tickets` lists every layer that holds sublayers with its sublayers' counts added
up. A layer number elsewhere in the answer (`outdated[].layer`, `split[].layers`) is a position in
that `layers` list, counting from 1: read its `address` to find it in your document.

### A stack of pull requests, one layer each

When you ship the work as a stack of pull requests, give each pull request's layer a `ref`: the
branch or commit that pull request ends at. That layer then shows its own diff, from the ref before
it to its own, so a file two pull requests both write reads whole in each of them:

```json
{
  "summary": "Team invitations as three pull requests.",
  "layers": [
    {
      "title": "Team invitations",
      "note": "An owner invites a teammate by email.",
      "layers": [
        { "title": "Invitation model", "ref": "invites-1-model" },
        { "title": "Send the email", "ref": "invites-2-mail" }
      ]
    },
    { "title": "Accept flow", "ref": "invites-3-accept" }
  ]
}
```

- Every layer that holds code carries a `ref`, or none does. Mixing them is refused as
  `MixedLayers`. A layer that holds sublayers carries a `ref` for all of them, or each of its
  sublayers carries its own.
- A layer starts at the `ref` of the layer before it. The first starts at the nearest branch below
  its own `ref`, the default branch when there is none, and becomes the review's base unless the
  reviewer set one. Give the first layer a `parent` when the stack starts somewhere else. A later layer whose `parent`
  is not the `ref` before it is refused as `StackGap`, and a ref that does not resolve as
  `UnknownRef`.
- Spans are optional. Without them the layer reads its files in adiff's order. With them, they count
  lines in that layer's own diff (`adiff patch show --layer 1.2`) and set the reading order inside
  it; `uncovered` names what they leave out, each run with its layer's `address`.
- A comment the reviewer wrote in a layer of the stack carries `layerAddress`, `layer`, `ticket`
  and `layerAt`, the commit that layer's `ref` was at when the comment was written. Its `file`,
  `start` and `end` are where the lines sit at your head now. Fix it in the pull request
  `layerAddress` names, and answer it by id as any comment.
- `adiff comment send --layer 1.2` writes a comment in that layer, with `--start` and `--end`
  counted in its own diff, the numbers `patch show --layer 1.2` prints. A file marked read with
  `file review --layer 1.2` is read in that layer only, and `review progress` counts the stack in
  `stack`, one entry per file per layer.
- `layers show` answers each layer's `ref`, `parent`, `at` and `from`, the commits its range runs
  between. `stackEnd` says the last ref stops short of the branch's head. Once a ref moves, `stale`
  is true and `moved` names the layers to set again.

One pull request of the stack can read in parts. Give the `ref` (and the `parent`, if any) to the
layer that holds the sublayers, and give each sublayer spans and no `ref`. The sublayers then slice
that pull request's diff by their spans, as plain layers slice a branch's, so a pull request of one
commit reads as its types, its logic, its wiring and its tests:

```json
{
  "layers": [
    {
      "title": "Team invitations",
      "ref": "invites-1",
      "layers": [
        { "title": "The invitation type", "spans": [{ "path": "src/invite.ts", "start": 1, "end": 3 }] },
        {
          "title": "Sending the email",
          "spans": [
            { "path": "src/mail.ts", "start": 1, "end": 2 },
            { "path": "src/invite.test.ts", "start": 1, "end": 3 }
          ]
        }
      ]
    },
    { "title": "Accept flow", "ref": "invites-2" }
  ]
}
```

- Count span lines in the pull request's diff, `adiff patch show --layer 1`. `uncovered` names the
  rows no sublayer holds, with the address of the layer that carries the `ref`: give each one to a
  sublayer. Until you do, they wait for the reviewer in one more sublayer, "not in any layer".
  `layers show` lists that sublayer with `unclaimed: true`. Leave it out when you set the layers
  again: adiff works it out anew, and drops it if you write it.
- `layers show` marks each sublayer `sliced: true`. Leave it out when you write the document back:
  adiff works it out from where the `ref` sits, and ignores it if you write it.
- That layer is one link of the stack: the next layer starts at its `ref`. A sublayer that also
  names a `ref` or a `parent` is refused as `MalformedLayers`.
- A comment written in such a sublayer carries that sublayer's `layerAddress`, and its lines are
  in the pull request's diff, as for any layer of the stack.

A stack of branches, each based on the one below and fixes merged up, is better set as a chain:
adiff works it out again on every read, so it never goes stale and you never set it again after a
push. Set it once, from the worktree of the top branch:

```bash
adiff layers set --worktree . --file - <<'JSON'
{"summary": "Team invitations, three pull requests.",
 "chain": {"base": "main",
  "groups": [{"title": "What it must do", "match": "\\.spec\\.ts$"}, {"title": "The logic", "match": "^src/"}],
  "branches": [{"branch": "invitations-model", "title": "Invitation model"},
               {"branch": "invitations-mail", "title": "Send the email"},
               {"branch": "team-invitations", "title": "Accept flow"}]}}
JSON
```

- Layer N shows what branch N adds over branch N−1, from where the two last met, so merge commits
  never show. `behind` names a layer whose branch below has commits not merged up yet.
- Each layer's `key` is its branch. A file the reviewer read stays read across rebuilds and
  amends, and a comment carries `layerKey`: fix it on that branch, and merge the fix up.
- `groups` order each layer's files: a file goes to the first group whose `match` its path matches.

Rules that make a layers worth reading:

- **Order is the point.** Layer 1 is what the reader must understand before layer 2 makes sense.
  Data model, then the code that uses it, then the surface, then the mechanical bits last.
- **A title is a claim, not a file name.** "Add the invitation API", never "changes to
  src/api/invites.ts".
- **Line numbers are the new side of the diff**, the same numbers `adiff comment take` reports. A
  span over new lines 255 to 265 also holds the lines removed between them. To claim removed lines
  by their old numbers, give the span `"side": "old"`: it holds only removed lines, never added ones.
  A file the branch deletes has no new lines, so its spans count old lines.
- **A note is a lead and a few points, not a paragraph.** The first line says how to read the
  layer or what it claims, in one clause. Then up to four lines, each starting `- `, each one
  decision or surprise the reviewer would otherwise miss. About 220 characters in all. Put names
  from code in backticks, and a newline between points, not semicolons. Leave out the file list
  (the review shows it), asides in parentheses (make one its own point if it matters) and anything
  the title already says.
- **Cover everything.** adiff computes coverage itself and answers with the changed lines no layer
  claims; those show up for the reviewer under "not in any layer" whatever you do. A layer set that
  quietly skips a third of the diff is worse than none, so put the leftovers in a final layer and
  say they are mechanical. Claim the lines you actually read: a span reaching past them counts only
  the changed lines inside it, so padding the range buys nothing.

The answer to `layers set` is the honest report — check it before you claim to be done:

```json
{"ok":true,"layers":{"version":1,"stale":false,"covered":7,"partial":1,"total":9,"uncovered":[{"path":"src/api/router.ts","start":40,"end":52}],"vanished":[],"layers":[{"title":"Add the invitation data model","files":["src/db/invites.ts"],"covered":1,"partial":0,"added":42,"removed":3,"vanished":[]}]}}

`covered`, `partial` and `vanished` appear per layer as well as for the document, so you can tell
which of your own layers is the thin one. `vanished` on a layer names paths it claims that are not
in the diff — usually a typo or a file that moved.

`added` and `removed` on a layer count the changed lines its own spans hold, by the same rule. A
line two layers both claim counts in each. `uncovered` names every changed line no layer holds: added
lines as runs of new line numbers, removed lines as runs of old line numbers with `"side": "old"`.
Copy a run into a layer as it is to claim it.

`layers set` refuses a document it cannot use and says which layer is wrong and why: a span that
ends before it starts, a span starting below line 1, a start or end that is not a whole number, a
block with no `kind`, a layer with no title, a layer holding one sublayer, a sublayer holding layers
of its own, a layer holding sublayers and spans together. It no longer drops a bad span quietly, so
a layer that used to cover less than you thought now fails loudly instead.
```

`total` counts hunks. `covered` counts the ones where every changed line sits inside a layer, and
`partial` the ones a layer explains only some of. `uncovered` names the runs of changed lines no
layer claims, so it reads as line numbers a reviewer would otherwise have to find alone: claim them
and set the layers again. Done means `uncovered` is empty and `shared` is zero. `vanished` names
paths a layer points at that this branch does not change, which usually means a typo in a path. Read
it back at any time with:

```bash
adiff layers show --worktree . --fields covered,partial,total,uncovered
```

`uncovered` does not always empty out by claiming lines you can see. A deleted line is counted at
the number it had in the old file, so a branch that cuts a file from 409 lines to 394 reports an
uncovered run at 395-409 — line numbers past the end of the file as it now stands. A span over the
new file cannot reach them; only a span whose `end` runs past the end of the file can. Write one, or
say the run is unreachable, rather than reading the leftover as a layer you forgot.

That case aside, claim the runs you explain and nothing more. A span from line 1 to past the end of
the file covers whatever happens to it, and it is the wrong trade: the terminal scopes a layer to the
lines it claims, so a layer claiming the whole file draws the whole diff, and eleven layers over one
file draw it eleven times. Staleness is cheap by comparison — adiff says when a set is stale and the
reviewer asks for another.

`shared` in the answer counts the hunks more than one layer claims. Coverage cannot see this: a
reading order whose layers each claim the whole diff reports the same `covered` as one whose layers
each claim their own run. Done means `uncovered` is empty **and** `shared` is zero.

`split` in the answer names each TypeScript or TSX function, method or function-valued constant
whose changed lines your layers cut between two or more layers, with its lines and those layers. A
reviewer reads half of it in one layer and the rest in another, so move the boundary until `split`
is empty. Count spans on the file as it is on disk now, never on a committed copy you have since
edited: spans counted on other text cover the right number of lines and still cut the wrong code.

Setting layers again supersedes the previous set and bumps `version`; the set records the commit it
was written for and the text each span held, and adiff reports it as `stale` once the branch moves
past that commit or the code under a span changes. `outdated` names each span whose lines changed. Once a
reviewer has a reading order, keep it true, as the next section says.

When you have published one, tell them the sidebar now holds it: `s` swaps between the layers and
the files, each layer shows the files it covers with the ones already reviewed ticked off, and `]`
and `[` walk those files in the order you put them in — from the last file of one layer into the
first of the next.

## Keep an existing reading order current, unasked

Once a branch has layers, check them after each change you make (a commit, an answered comment, a
rebase) and before you say the work is ready:

```bash
adiff layers show --worktree . --fields stale,uncovered,shared,vanished,outdated,split
```

If `uncovered` is not empty, `stale` is true, `vanished` names a path, `outdated` names a span or
`split` names a function, write a new revision with
`adiff layers set` right away. Put new runs into the layer whose claim they serve, and add a final
layer only for lines that serve none. When the base moved, read the diff again rather than patching
line numbers. Done means `uncovered` is empty, `shared` is zero and `split` is empty.

Do it silently: it is upkeep, not news, so do not ask first and do not report it unless the reviewer
asks. `NoLayers` (exit 3) means the branch has no reading order, and then you write one only when
asked.

## Helping draft a review of somebody else's pull request

Sometimes the reviewer is not reading your work — they are reading a stranger's pull request,
checked out into this worktree, and want you to think it through with them before they say anything
on it. You learn that from the comment itself: a comment written on somebody else's pull request
carries `"theirs": true`. Read it before anything else you do with the comment.

```json
{"id":"c7","file":"src/retry.ts","start":40,"end":52,"snippet":"…","body":"is this retry loop safe?","theirs":true}
```

On such a branch the code is not yours to change. **Never edit, commit or push.** A comment that
reads like a fix request is a point the reviewer wants made to the author: answer it with
`comment answer`, in prose, and put the wording the author should read in a draft. A comment with
no `theirs` is your own work, and the rest of this skill applies.

A note to the author is **held** as a draft. Nothing reaches the forge until the reviewer sends it.

```bash
adiff draft list --repo . --branch their-change
adiff draft add --repo . --branch their-change --file src/api.ts --start 40 --end 52 --body "…"
adiff draft edit --repo . --branch their-change --id d1 --body "…"
adiff draft drop --repo . --branch their-change --id d1
```

Leave `--reviewer` to the page. Your drafts stay unread until the reviewer opens them.

`draft add` anchors the same way `comment send` does, so `--side old` is the version being replaced.
In a stack, `--layer <address>` reads the lines in that layer's own diff, as `comment send --layer`
does; `draft list` then gives the note's head lines plus `layerAt` and `layerLines`.
The `id` you pass to `draft edit` and `draft drop` is the one `draft list` reports.

A comment can ask you to rewrite one draft in particular. It carries `"draft": "<id>"` beside
`theirs`, and its body is the instruction:

```json
{"id":"c8","body":"shorter, and less sure","theirs":true,"draft":"4f1c…"}
```

Rewrite that draft with `draft edit`, then answer the comment by its id, saying what you changed. A
draft you wrote or rewrote reads as unread in the review until the reviewer opens it, and the review
will not send while one is unread, so say you rewrote it rather than leaving the reviewer to notice.

Rules for drafting on somebody else's behalf:

- **You never write to the pull request.** `draft send`, `remark reply` and `remark accept` all do,
  and every one is the reviewer's, not yours. The reviewer signs the review, so the reviewer sends
  it. Anything that must reach the pull request goes through a draft.
- **Write what the reviewer meant, not what you would say.** They told you the point; your job is
  the wording. If you are not sure what the point is, ask rather than inventing one.
- **One draft per point.** A held comment that covers three things cannot be dropped in part.
- **Say what you drafted.** List the drafts back after you write them, so the reviewer can read
  them over rather than discovering them at the moment of sending.
- **A draft is not a review of the reviewer.** Do not soften a point they meant sharply, or sharpen
  one they meant gently.

## Discovering the rest

```bash
adiff describe
```

Returns every command with its options, which are required, which part of the loop it belongs to,
and where its payload sits. `adiff <command> --help` says the same for one command in plain text.
Use either instead of guessing, and use `--fields` to keep answers small:

```bash
adiff branch list --repo . --fields branch,files
```
