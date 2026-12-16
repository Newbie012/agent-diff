# PRD-004 — Comment delivery

> Filing a comment against a worktree, and handing it to the agent working there until it is
> answered.

- **Status:** `accepted`
- **Owner:** TBD
- **Last updated:** 2026-11-29

## Problem Statement

A review comment is worthless until the agent acts on it. Pasting it into chat means retyping the
file and the line numbers, and it only works if the agent's session happens to be in front of the
reviewer. If the agent is mid-task, or restarting, or the reviewer wants to write six comments and
walk away, there is nowhere to put them.

## Solution

A comment is written to the [store](CONTEXT.md#store), under the worktree it belongs to. The
reviewer does not need the agent to be running, and the agent does not need the reviewer to be. The
[inbox](CONTEXT.md#inbox) is append-only, so nothing a reviewer wrote can be lost by anything the
agent does.

The agent [takes](CONTEXT.md#take) every comment it still owes an answer. A comment comes back on
every take until it is retired — answered by the agent, or [settled](CONTEXT.md#settle) or removed
by the reviewer — so an agent that took a comment and never answered it is handed it again, and
nothing goes missing between two takes.

## User Stories

1. As a `reviewer`, I want to write comments while the agent is busy, so that reviewing is not
   gated on the agent's attention.
2. As an `agent`, I want every comment I still owe an answer, so that a point I never got round to
   is one I am handed again rather than one nobody chases.
3. As an `agent`, I want to wait for the next comment, so that I can sit in a review loop instead
   of polling.
4. As an `agent`, I want an empty answer when nothing is waiting, so that quiet is distinguishable
   from broken.
5. As a `reviewer`, I want everything to still be there after a restart, so that the store is the
   contract rather than the process.
6. As a `reviewer`, I want a comment to go the moment I finish writing it, so that there is no
   second step between having a point and the agent having it.
7. As a `reviewer`, I want to write back to an answer, so that a point that was not understood the
   first time can be pressed without opening a second thread about the same line.
8. As an `agent`, I want a reply to arrive with the conversation it belongs to, so that "no, the
   other one" is something I can act on.

## Implementation Decisions

### Owns

The on-disk layout of review state, appending a submission, and working out what the agent is
still owed.

### Does not own

Building the [anchor](CONTEXT.md#anchor) ([PRD 002](002-diff-and-anchoring.md)); what the agent
does with a comment (`skills/adiff/SKILL.md`); [vouches](CONTEXT.md#vouched), which share the state
file but are owned by [PRD 005](005-vouching-and-progress.md).

### Public contract

State lives under a root — `~/.adiff` by default, `ADIFF_ROOT` to override:

```text
<root>/branches/<slug>/inbox.jsonl   append-only submissions
<root>/branches/<slug>/outbox.jsonl  append-only answers
<root>/branches/<slug>/state.json    vouches, settled and removed threads, and what has been read
<root>/branches/<slug>/wait.json     which wait is listening
```

- **The slug is derived from the repository and the branch, not from where the worktree sits.** A
  review belongs to a branch; the directory it was read in is an accident of how the work was set
  up. Keying on the path meant renaming a worktree, or checking the branch out somewhere else, left
  the whole review behind with nothing to say it had happened. The repository is identified by its
  common git directory, which every worktree of one repository shares, so worktrees of the same
  repository agree on the store and different branches still keep their own.
- **A store written under the old key is adopted on first use**, by renaming it to the new one. A
  key that changes shape without a migration orphans every review written before it, silently,
  which is the failure this rule exists to prevent. Adoption happens once per branch and leaves the
  contents untouched.
- **A file the store rewrites is replaced whole.** State, layers, remarks, drafts, settings,
  `watch.json` and `wait.json` are written to a file beside them and renamed into place. A write over the old file
  let a reader that came in mid-write see half of it, and a mark made at the same moment as another
  exited with an error. A reader now sees the old file or the new one.
- **A submission is one line of JSON** carrying its id, timestamp, the HEAD it was written
  against, and its comments. Appending never rewrites what is there.
- **A comment says when it was written on somebody else's pull request**, and which draft it asks
  the agent to rewrite, and taking hands both through untouched. The agent reads the first as "do
  not change this code" and the second as "edit that draft and no other"
  ([PRD 012](012-reviewing-someone-elses-work.md)).
- **Taking returns every comment that is still owed an answer**, oldest first, and keeps returning
  it until one exists. Taking with nothing owed returns an empty list and a zero exit. What taking
  writes is the time each comment was first picked up, which is how the review screen says a comment
  is waiting on the agent; taking again hands the same comments over and leaves that time alone.
- **The adiff action listens for the T3 Code thread that opened the review.** The page
  shows an agent listening while the action runs. New comments and replies wake the thread
  without another click. One request covers all comments waiting together. The same comments
  cannot keep waking the thread while the agent works. Only the agent's take marks them picked
  up. The listener stays ready after each take and answer. Opening the same review again
  remembers which comments the thread heard about until collection. Reopening an unanswered
  point after collection wakes the thread again.
- **Each T3 Code thread listens to its own worktree.** Two threads can review separate
  worktrees of one repository at once. Each comment wakes only the thread listening on its
  branch. A thread cannot subscribe to a second worktree while it belongs to the first.
- **The newest listener owns the review.** A new T3 action replaces the previous listener on
  the same record as a wait. Changing branches ends the old subscription. While a question
  awaits an answer in T3, adiff defers the request and checks again. Each delivery checks the
  thread, worktree and branch. A failed send leaves the comments available and reports the
  failure. Stopping the action ends the subscription.
- **Sending a review to T3 Code leaves the comments for the agent to take.** If a comment
  needs an answer, the reviewer can ask the current T3 thread to take and answer the review
  by id. Only the request travels to T3. The comments stay in the store, with no change to
  their pickup times, even if T3 is unavailable. With nothing owed, no message is sent.
- **A wait hands over only what this review has not handed over before.** An agent listening in
  the background re-arms its wait after each comment. A wait that handed back every owed comment
  ended at once on the comment the agent was already working on, so the agent was woken over and
  over by work it had. `comment take --wait` returns only the owed comments with no recorded take
  time, and keeps waiting through owed comments that were taken, so the wait ends on something new
  or runs out with an empty list. A reply is a comment with its own id, so it is new. Reopening a
  settled thread clears the take time of the comment that started it, because the reviewer saying a
  point is open again is something the agent has not heard. A take with no `--wait` collects
  everything still owed, which is how a session starts.
- **`--new` is retired.** The option used to ask a wait for this behavior, and agents left it off:
  the waits they armed woke them on comments they already held. Every wait now behaves the way
  `--new` asked. Beside `--wait`, `--new` is accepted and changes nothing, because it asks for
  exactly what the wait does, and an agent following an older installed skill must keep listening:
  skills update separately from the binary, and a refused background wait ends at once, so the
  agent would stop listening without noticing. On a take with no `--wait`, `--new` would now mean
  something the take does not do, so that take fails with `RemovedOption` on stderr and exit 2,
  and the reason says to give `--wait` to hand over only new comments.
- **An answer is what retires a comment, not the act of reading it.** A cursor that advanced on read
  made delivery at-most-once: an agent that took five comments and answered three — because it ran
  out of room, was interrupted, or simply lost track — left two that nothing would hand over again
  and no screen would report. The reviewer saw them as sent forever. Since the inbox is append-only
  and the outbox says exactly which comments were answered, what the agent is owed can be derived
  rather than remembered, and a dropped comment comes back by itself.
- **Settling is reversible, and `d` is what reverses it.** A thread is settled on the reviewer's
  judgement that the point is closed, and that judgement can be wrong: the fix was not what they
  read it to be, or the next file showed the same thing again. Pressing the settle key on a settled
  thread takes it back — the thread opens where it stands, the agent is owed an answer again if it
  never gave one, and the footer names the key as the way back rather than as a second way to
  settle. Settling marks every answer on the thread read, so taking it back marks them unread
  again: a thread the reviewer has reopened is one they have not finished reading. Only a thread
  the cursor is standing on can be taken back, because the key also reaches a thread from the code
  line above it, where the reviewer can see no thread to be reversing. A settled thread is out of the
  diff, so `l` opens it first; the key pressed on its line says so. Settling from the panel still
  brings the next thread to the cursor, so a pass through a review is one key per thread; taking one
  back keeps the cursor on the thread it reopened, since the reviewer is looking at that thread
  rather than sweeping. Two presses in a row therefore settle two threads, and the footer says which
  the key will do before it is pressed.
- **The reviewer can retire a comment too, by settling or removing it.** Both are the reviewer
  saying they no longer need an answer, so both stop the comment coming back. Without that, a point
  the reviewer had given up on would follow the agent forever.
- **What the branch list counts is what the agent still owes**, not what it has yet to read. The two
  were the same only while reading and answering were the same act.
- **A comment handed to the agent is flattened out of its submission** into one record per comment:
  timestamp, HEAD, file, side, start, end, snippet, body. The agent never has to understand
  batching to read a comment.
- **A comment carries its id to the agent.** The id is what an answer refers to, so a hand-over
  without it cannot be replied to.
- **A comment on code a layer explains carries that layer's title to the agent.** The work the
  comment asks for moves the code the layer describes, so the agent that acts on it owes a new
  revision of the layers as well as an answer. The title is worked out when the comment is handed
  over, against the reading order as it stands, and nothing about a layer is written on the comment:
  a title recorded when the comment was filed would name a layer a later revision had renamed, and
  a comment filed before the reading order existed would never name one at all. Where two layers
  claim the line, the tighter span wins, because it is the layer written about that code rather than
  around it. A comment on code no layer claims carries no layer, and neither does any comment on a
  branch with no reading order. A comment that carries `layer` also carries `layerAddress`, the layer's
  address in the reading order, and one on a [sublayer](CONTEXT.md#sublayer)'s code carries `ticket`,
  the title of the ticket above it ([PRD 006](006-narrative-review.md)).
- **An answer is one line of JSON** in the outbox: the comment it answers, its body, the HEAD it
  was written against, whether it asks the reviewer something, and when. Appending never rewrites.
- **The agent can say what it is doing on a comment it took, in one line.** Between taking a
  comment and answering it, the reviewer saw only that the agent had picked it up, and a point that
  takes ten minutes looked the same as one the agent had dropped. `comment doing` records a short
  line against the thread ("Editing driver.ts") and when it was said; saying it again replaces it.
  `comment list` reports the latest line as `doing`, with `body` and `at`. An answer, a settle or a
  remove clears it, because each of those ends the work the line described. The line is kept in
  `state.json` beside what was taken, so a client watching the branch's folder hears it change like
  any other comment change. A line said on a reply belongs to the thread the reply continues. The
  line is one line: an empty one, or one with a line break, is refused.
- **A question can offer the reviewer two to four answers to pick from.** An agent that asks "drop
  it, or keep it and map the error?" already knows the answers it expects, and the reviewer had to
  type one back. `comment answer --choice` may be given two to four times; it marks the answer as a
  question, and `comment list` carries the choices on that answer and on its turn as `choices`.
  Fewer than two, more than four, or an empty one is refused. Picking one is an ordinary reply that
  happens to carry the choice's words: nothing else about the thread changes, and an answer written
  before choices existed reads as one without them.
- **Answers are read on demand, not handed over.** The reviewer is sitting in front of a screen and
  re-reads the branch, so nothing has to remember what they have seen. What the agent is owed is
  worked out from the inbox and the outbox each time, and there is no second record to corrupt.
- **Only the reviewer settles a thread.** An agent can answer, and can say its answer asks
  something, but a point is closed by the person who raised it. An agent that could close its own
  thread could end a conversation the reviewer never read.
- **A thread is settled from the terminal, on the thread itself.** The cursor stops on a thread as
  well as on code, so the reviewer settles the one they are looking at. A line carrying two threads
  offers each in turn, and settling elsewhere needs a thread named by id, which is what the command
  line is for.
- **The review panel settles and removes the thread it is standing on.** Not every comment can be
  reached from the diff: the file it was written on may have been deleted since, or simply not be
  the file on the screen, and then the cursor can never stand on it. The panel lists those comments
  either way, so a panel that could show a comment but not act on it left the reviewer with a point
  they could see, could not settle, and could only be rid of from the command line. With the panel
  focused, settling and removing act on the entry under its cursor, and the footer offers the key
  there for the same reason it offers it on a thread in the diff.
- **A comment is only lost when its code is gone from the file, not from the hunks.** Placement used to look only
  for the snippet in the rows the diff holds, and a diff holds a few lines of context, so a
  comment on a line ten lines above a change was reported as not in the diff — reliably, on every
  reload, for a comment sitting in a fold the reviewer could open. Where the hunks cannot place a
  comment, the file itself is searched — for every line of the quote, in order, not just its last
  one, and only when the quote names something rather than being a brace or a `*/`. The nearest
  place the whole quote still reads the same is where the comment sits. Matching one line was enough
  to hang a comment about a deleted doc comment on the next `*/` in the file, which is worse than
  saying the code is gone. Only a comment whose file has left the branch, or whose quoted line is nowhere in
  that file, counts as lost.

- **The comments the branch moved past are folded away, and counted.** They cannot be acted on where
  they were written, they arrive steadily because the agent keeps working, and every one of them sat
  in the list between comments that still matter. The panel keeps them in a section of their own,
  under one row saying how many there are and which key opens them; opening it walks the cursor into
  the first of them, and closing it puts them away again. Nothing is hidden: the count is always on
  the screen, and a comment inside the fold can still be read, replied to, settled and removed.

- **A comment the diff can no longer place shows the code it was written on.** The usual reason a
  comment loses its line is that the agent did what the comment asked, so the code it quoted is not
  in the diff any more. The panel said "not in the diff" and going to it said it was outside this
  diff, which left the reviewer holding a sentence about code they could no longer read, on the one
  occasion they most wanted to compare it with the fix. The panel now quotes, under the comment it
  is standing on, the lines that were stored with it when it was written, oldest state and all, and
  going to it opens the thread in full, reviewer and agent turns with the quoted code beneath, and
  says the diff no longer has that line. It does so whenever the comment is not placed, even when
  another line now carries the number the comment was written at; jumping to that line showed code
  the comment was never about, with no comment drawn against it.

- **Settling a thread leaves the cursor where the reviewer was.** Reading the review again after a
  settle rebuilds the list from the top, and the panel went with it, so settling the second of
  three threads put the reviewer back on the first. Where they were is what they were reading, so
  the cursor keeps its place in the list and the next thread comes to it. It does not follow the
  thread it just settled: a settled thread is listed under Settled, below everything still open, so
  following it walked the reviewer to the bottom of their own review and made settling a column of
  threads a trip back to the top for each one. Removing a thread keeps the place the same way.

- **A thread is one stop, not one per row.** Wrapped over several rows and carrying answers, a
  thread can run to eight; stepping through each of them costs keystrokes for nothing, because
  every action applies to the whole thread.
- **A thread is not a place to write from.** Selection covers code, since a comment anchors to
  code, so starting a selection from a thread begins on the line that thread belongs to.
- **Walking comments stops on the open ones.** A reviewer moving through a review wants what still
  needs them, so a settled thread is stepped over.
- **A settled thread takes no row in the diff; the line it was written on carries a mark.** A
  settled thread used to fold to one row, and four of them settled on one line put four rows between
  a function's name and its parameters: rows about code nobody was discussing any more, adding up
  with every settle. Now the line carries ✓ in the gutter and the file's header says how many threads
  in it are settled, because a comment that vanishes without a trace leaves a reviewer wondering
  whether they wrote one. `l` on that line opens its settled threads under it, and `h` puts them
  back. Settling a thread moves it into the gutter as it settles, which is the point of settling it;
  reopening it, or replying to it, puts it back in the diff.
- **A line shows the loudest mark among its threads.** When an open thread and settled ones share a
  line, the gutter shows the open thread's mark, because that thread still needs the reviewer, and
  the open thread's head says how many settled threads sit beside it.
- **A thread is stale when its comment was written against an older HEAD**, the same rule
  [layers](006-narrative-review.md) use. The code under discussion has moved; the answer may no
  longer describe it.
- **A comment goes out the moment it is written, unless the reviewer says otherwise.** Review
  carried two ways of sending with nothing to choose between them, and a reviewer using it for a
  while has no use for the second by default. It is a preference now, off unless asked for, and
  what it changes is when the submission is made rather than what a submission is
  ([PRD 011](011-preferences.md)). What the default protects is the reviewer who never asked: the
  agent is reading the store rather than sitting in the room, so a point held back is a point not
  yet made, and a half-written review is one that can be walked away from.
- **Nothing that has been sent can be reworded or withdrawn.** A submission is append-only and the
  agent may already have acted on it. Rewording a point that has gone is a new comment, or an
  answer.
- **A reply is a comment that continues a thread, not a new one.** A point that was answered badly
  had nowhere to go: the reviewer could settle it, remove it, or write a second comment on the same
  line that the agent had no reason to connect to the first. A reply carries the id of the comment
  it continues and the anchor of that comment, so it travels the same append-only inbox, is owed an
  answer like any comment, and comes back until it has one. Delivery learns nothing new.

- **A reply is handed over with the conversation so far** — the point that started the thread and
  every answer and reply since, oldest first. An agent that receives "no, the other one" on its own
  cannot act on it, and the store already holds what it needs.

- **Replying to a settled thread opens it again.** Settling says the reviewer needs nothing more;
  writing again says they do. Leaving it settled would hide the reply behind a folded thread and
  leave the agent owing an answer nobody could see.

- **A thread is one conversation on screen, in the order it happened.** The reviewer's point, the
  agent's answer, the reply, the answer to that — a thread that showed the reviewer's messages
  together and the agent's together would read as two monologues rather than the exchange it was.

- **What is unread is what the agent said.** A reviewer does not need telling about their own
  replies, so the count that draws the eye to a thread still counts answers.

- **Sending, settling and removing use the branch the review already read.** Each of them resolved
  the worktree again, and sending diffed every file in the branch at full context to anchor one
  comment in one of them. On a branch of a hundred and thirty-one files that was a fifth of a
  second between pressing the key and seeing anything. The terminal keeps what it opened the branch
  with; the command line, which holds nothing, still resolves for itself.

- **A sent comment can be removed from the review, which is not the same as unsending it.** A point
  made by mistake, or overtaken by the code moving on, sits in the diff with no way to be rid of
  it. Removing takes it out of the reviewer's view and leaves the delivery record whole: the batch
  still carries it, a take that handed it over still happened, and any answer to it still stands.
  Removing is what a reviewer does to a point they should not have made; settling is what they do
  to a point the agent addressed.
- **A removed comment is still reported to the agent, marked removed.** An agent that has answered
  deserves to learn its answer is no longer wanted, and one that has not read it yet learns not to
  start. Hiding the comment from both sides would make the reviewer's screen and the record
  disagree, and the record is what the agent works from.
- **Removing is undone by restoring.** Nothing is deleted, so a comment removed by mistake comes
  back with its answers and its settled state intact. The terminal names the command that undoes it
  as it removes, because a reviewer who has just made something vanish is the one who needs to know
  it is recoverable.
- **`D` settles every answer the reviewer has already read.** A pass over a long review leaves a
  dozen points that were answered, read, and are done with — and scrolling past them is the cost of
  not saying so one at a time. Only a thread that has an answer and has been opened qualifies:
  settling a point the agent never answered would close a conversation that never happened, and
  settling one whose answer has not been read would close it unread.

- **A comment out of reach of the diff is still read, settled and removed from the panel.** The
  lines a comment was written against can leave the diff — the branch moves on, the file is reverted
  — and the comment then had no way to be opened, so its answer stayed unread and its thread stayed
  open forever. Opening it from the panel counts as reading it even when there is nowhere to jump
  to, and settling or removing it marks whatever it was answered with as read.

- **Settling a thread from the panel leaves the cursor on that thread.** Settling moves it from what
  the agent holds to what it has answered, and a cursor that is only a position in a list then lands
  on whichever thread has taken its place. The cursor follows the thread it acted on.

- **An answer stays unread until the reviewer opens it.** Which answers have been read is kept
  beside the comments, not in the session, because the reason to mark one read is to know what is
  left — and a reviewer who reloads the branch to pick up an answer was losing exactly that. The
  review panel counts what is unread and drops the count for a comment when it is opened.

- **An answer that lands while the reviewer reads is announced, not applied.** The terminal watches
  the outbox, which only an agent writes, and says how many answers arrived and which key pulls
  them. The screen does not change until the reviewer asks: no rows appear under the cursor, no
  scroll moves, nothing they are typing is disturbed. A reviewer mid-comment is mid-thought, and a
  screen that rewrites itself costs more than the wait.
- **The announcement stays until it is acted on.** It is not a notice that fades, because its
  purpose is to be there when the reviewer next looks up.
- **The announcement names which comments were answered, not only how many.** A count tells a
  reviewer that pulling is worth doing without telling them whether it is worth doing now, so the
  answered comments are listed by file, line, and the words the reviewer wrote, in the
  [review panel](003-review-terminal.md#the-review-panel). The bodies of the answers stay out of
  the diff until the reviewer pulls: what changes before they ask is a list beside the code, never
  the code itself. A footer message is also outlived by the next notice, and the panel is not.
- **Pulling holds the reader's place.** Reading again keeps the file and line they were on rather
  than jumping to what arrived, for the same reason: they chose when to look, and they did not ask
  to be moved.
- **Waiting is polling with a deadline.** A wait that expires returns an empty list, not an error.
- **A wait outside its bound is refused, never quietly dropped.** `--wait` takes a whole number of
  seconds from 1 to 86400. An expired wait and a wait that never started answer with the same empty
  list, so a value adiff cannot honour has to fail loudly: `BadOption` on stderr with exit 2, naming
  the most it takes. Without that, a caller that asked for an hour of listening reads "nothing
  arrived" and believes it is armed.
- **One [wait](CONTEXT.md#wait) listens per worktree, and the newest one is it.** An agent loses
  track of a wait it left in the background, after its context is compacted or a turn is cut short,
  and arms a second one. Two waits then both woke on the same comment, and two copies of the agent
  answered it. A `comment take --wait` now records itself in `wait.json` as it starts. The wait that
  was listening before it reads that record on its next poll, within half a second, and ends: exit
  0, an empty `comments` array, `"replaced": true`, and a hint saying a newer wait on this worktree
  took over and this one should stay ended. The older wait hands over nothing from the moment the
  newer one starts, because the check and the hand-over happen under the lock the newer wait took
  to record itself. A comment written while two waits overlap therefore reaches one of them.
- **`adiff mcp --push` listens on the same record.** It hands new comments over as a wait does, it
  leaves a wait that is still looking alone, and a wait started after it replaces it
  ([PRD 015](015-an-mcp-server.md)).
- **`replaced` appears only on a wait that was replaced.** A wait that ran out, a wait that handed
  comments over and a take with no wait all answer as they did before, with no `replaced` field. An
  agent tells "nothing arrived, listen again" from "another wait is listening, stop" by that one
  field.
- **A take with no `--wait` leaves the listening wait alone.** It is one read and it is over, so
  there is no second listener to end. An agent runs a plain take at the start of a session to
  collect everything it owes while its wait keeps running. A plain take hands over every owed
  comment whether or not a wait handed it over earlier, which is what it is for. The comments it
  collects are recorded as taken, so the wait keeps listening through them.
- **A wait that was killed leaves its record behind, and the next wait writes over it.** Nothing
  reads the record except a running wait checking whether it is still the one listening.
- **Missing files read as empty.** A worktree that has never been reviewed has an empty inbox and
  default state, not a failure.

### Deferred decisions

| Decision | Trigger |
| --- | --- |
| Watching the inbox rather than polling it | Poll latency being noticed in a real review loop |
| Threading a reply to an answer, rather than one exchange per comment | A comment needing more than one round to settle |
| Pruning old inboxes | A store large enough to notice |

## Testing Decisions

Observed at the store boundary, read back through the same module production uses. There is no
test-only read path into the store; a test that read the JSONL directly would pass while the
public read was broken.

Behaviors that must be covered:

- A comment written by the reviewer is handed to the agent with its anchor intact.
- A comment with no answer is handed over again on the next take, and stops once it has one.
- A wait runs out empty while the only owed comment was already taken, and ends on a comment written
  during the wait, on a reply, on a settled comment the reviewer reopened, and on a removed one they
  restored; a take with no wait still hands over every owed comment; a wait given `--new` runs as if it were left out; a take given `--new` with no wait is refused.
- A second wait started on a worktree ends the first one with no comments and `replaced`, a comment
  written afterwards is handed to the second wait alone, a wait that runs out carries no `replaced`,
  and a take with no wait leaves the listening wait running.
- A comment written after the agent caught up is handed over on the next take.
- An answer written by the agent reaches the reviewer against the comment it belongs to.
- A settled thread reads as settled to both sides, and an agent cannot settle one.
- A settled thread taken back is owed to the agent again, and reads as open to the reviewer.
- A settled thread leaves the diff and marks its line, `l` on that line opens it and `h` puts it
  back, the file's header counts it, and a line holding an open thread too shows the open one's
  mark.
- Taking a thread back from the panel leaves the cursor on the thread that came back.
- Reopening a thread that is not settled is refused.
- A removed comment leaves the reviewer's view, still reads as removed to the agent, leaves the
  delivery record untouched, and comes back on restore.
- A comment on code a layer explains is handed over with that layer's title, a comment on code no
  layer claims with none, a reply carries the layer its thread sits in, and a layers rewritten after
  the comment was filed hands over the title it carries now.
- What the agent says it is doing shows on the thread, is replaced by the next line, and clears on
  an answer, a settle or a remove; a client watching through `serve` hears it change.
- A question offered with choices lists them on its turn, and a question with one choice, or five,
  is refused.
- A vouch recorded before a take survives it. This is the regression guard for the merge rule
  above, and it is the one that would have gone unnoticed.

## Out of Scope

- Notifying a running agent process. adiff writes to the store; waking up is the agent's loop.
- Any transport other than the filesystem.
- Review state shared between machines or people.

## Further Notes

Retiring a comment is a record, not a delete. The inbox keeps everything, so a reviewer can always
see what they sent, and a bug in what counts as retired is fixed by correcting that record rather
than by recovering lost comments.
