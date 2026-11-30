# PRD-017 — A stack in one review

> A layer can name the commits it explains, so a stack of pull requests reads as one review: a
> ticket per layer, a pull request per sublayer, and each sublayer showing its own diff.

- **Status:** `draft`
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
  `layers set` records both names and the commits they resolved to.
- **A document is stacked or sliced, never both.** When any layer carries a `ref`, every layer that
  holds code must carry one, or `layers set` refuses with `MixedLayers`, naming the layers without
  one. A ticket carries none; its sublayers do.
- **A stack has no gaps.** A layer whose `parent` is not the `ref` before it is refused with
  `StackGap`, naming both layers and both commits, unless it says `"parent"` itself. A stack whose
  last `ref` is not the branch's head is set, and `layers show` reports `stackEnd` with both
  commits, so a reviewer knows the stack stops short of the branch.
- **A ranged layer's diff is `parent..ref`.** `patch show --layer <address>` answers it in the same
  shape as the branch's patch. The layer's `files`, `added` and `removed` are that diff's.
- **Spans in a ranged layer are in its own diff's line numbers.** They order the reading inside the
  layer and are optional; a ranged layer with no spans reads its files in adiff's order. Coverage
  is counted per ranged layer against its own diff: `uncovered` names the rows of that diff its
  spans leave out, each with its layer's address. A stack has no `not in any layer` layer, since
  every commit of the stack sits in exactly one range.
- **A comment written in a ranged layer anchors to the file at its `ref`.** `comment send` takes
  `--layer <address>`, and lines are read in that layer's diff. `comment list` and `comment take`
  report the comment where it sits at the branch's head, as for any comment, plus `layerAddress`,
  `layer`, `ticket` and `at`, the `ref` commit it was written on.
- **A file is marked read in a ranged layer at its blob at `ref`.** `file review --layer` takes the
  address as today. The mark lapses when the layer's `ref` resolves to a commit whose blob for that
  file differs, as a force-push does.
- **A stacked document goes stale when a `ref` moves.** `layers show` reports `stale` and names the
  layers whose `ref` now resolves to another commit than the one recorded. Their spans are not
  checked against the new code until the agent sets the layers again.
- **Files mode is the branch's diff.** In a stacked review the file tree and its comments work on
  the branch's base-to-head diff exactly as they do without layers.

### Deferred decisions

- **Ranged layers that read the same file at different versions in one screen.** The terminal and
  the page open one layer's diff at a time; comparing two pull requests side by side waits for a
  reviewer who asks.
- **Mixing sliced and ranged layers.** Refused for now. Revisit if an agent needs a reading order
  over part of a stack's final diff.
- **Branches as refs that move after `layers set`.** Recorded and reported as stale; following a
  branch automatically waits until stale stacks turn out to be common.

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

## Open questions for the owner

1. **Does a ranged layer need spans at all?** Spans give the reading order inside a pull request
   (specs, then skeleton, then logic). Without them, each pull request reads in file order.
2. **Should a stack also be sliceable?** This draft refuses a document that mixes ranges and spans
   over the final diff. That keeps the rules simple and leaves one way to read a stack.
3. **Where does the page put "this pull request" versus "the whole branch"?** This draft keeps
   files mode as the whole branch and the layers rail as the stack.
