# PRD-017 — A stack in one review

> A layer can name the commits it explains, so a stack of pull requests reads as one review: a
> ticket per layer, a pull request per sublayer, and each sublayer showing its own diff.

- **Status:** `active` — adiff records ranges, checks them, and answers each ranged layer's diff on
  the command surface. Comments and read marks in a ranged layer, the terminal and the page are
  still to come.
- **Owner:** TBD
- **Last updated:** 2026-11-30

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
  of the layer before it in reading order, and the first ranged layer starts at the review's base.
  `layers set` records both names and the commits they resolved to, and `layers set` and
  `layers show` give every ranged layer back with `ref`, `parent`, `at`, the commit `ref` resolved
  to, and `from`, the commit `parent` resolved to. A `ref` or `parent` that does not resolve is
  refused as `UnknownRef`, naming the layer by its address and title, and the name it gave. A
  `parent` without a `ref` is refused as `MalformedLayers`.
- **A document is stacked or sliced, never both.** When any layer carries a `ref`, every layer that
  holds code must carry one, or `layers set` refuses with `MixedLayers`, naming the layers without
  one. A ticket carries none; its sublayers do.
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
  `--layer <address>`, and lines are read in that layer's diff. `comment list` and `comment take`
  report the comment where it sits at the branch's head, as for any comment, plus `layerAddress`,
  `layer`, `ticket` and `at`, the `ref` commit it was written on.
- **A file is marked read in a ranged layer at its blob at `ref`.** `file review --layer` takes the
  address as today. The mark lapses when the layer's `ref` resolves to a commit whose blob for that
  file differs, as a force-push does.
- **A stacked document goes stale when a `ref` moves.** `layers show` reports `stale` and `moved`,
  which names each layer whose `ref` now resolves to another commit than the one recorded: its
  `address`, `title`, `ref`, the commit it `was` and the one it is `now`. A commit on top of the
  last `ref` leaves the stack current, and reported by `stackEnd`. Its layers' diffs stay the
  recorded commits' diffs, and their spans are not checked against the new code until the agent
  sets the layers again. The branch list marks the stack stale by the same rule.
- **Files mode is the branch's diff.** In a stacked review the file tree and its comments work on
  the branch's base-to-head diff exactly as they do without layers: `patch show` without `--layer`
  answers that diff with no row tagged with a layer.

### Deferred decisions

- **Ranged layers that read the same file at different versions in one screen.** The terminal and
  the page open one layer's diff at a time; comparing two pull requests side by side waits for a
  reviewer who asks.
- **Mixing sliced and ranged layers.** Refused for now. Revisit if an agent needs a reading order
  over part of a stack's final diff.
- **Branches as refs that move after `layers set`.** Recorded and reported as stale; following a
  branch automatically waits until stale stacks turn out to be common.
- **A stack whose lower pull requests are branches.** adiff guesses a review's base as the nearest
  branch below the one under review, so the base of a stack of branches is the pull request under
  the top one. Until adiff reads the stack when it guesses the base, the agent sets the base to the
  stack's bottom with `adiff base set`.

## Testing Decisions

- Through the driver, as every PRD: a branch built as a stack of commits, a stacked document set
  over it, and assertions on what `layers set`, `layers show`, `patch show --layer`, `comment take`
  and the terminal's rail and diff show.
- A file the stack writes twice reads whole in each sublayer.
- A comment written in a sublayer is taken by the agent at its head lines with the sublayer's
  address, and settles by id.
- A force-pushed sublayer lapses its marks and reads as stale.
- Each refusal (`MixedLayers`, `StackGap`, a `ref` that does not resolve) names the layer.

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
