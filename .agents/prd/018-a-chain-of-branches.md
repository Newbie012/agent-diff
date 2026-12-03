# PRD-018 — A chain of branches

> A review can be a chain of branches over a base, read live, so a stack of pull requests that is
> rebuilt, amended or merged up keeps everything the reviewer already read, and shows only what
> changed since.

- **Status:** `accepted`
- **Owner:** TBD
- **Last updated:** 2026-12-03

## Problem Statement

A stack of pull requests is a chain of branches, each based on the one below, and an agent carries a
fix up the chain by merging each branch into the one above it. PRD 017 reads such a stack, but only
as commits pinned when the layers were set. Every pass of fixes moves the branches, so the stack
reads as stale until the layers are set again, and a stack whose layers name commits rather than
branches loses every read mark and every comment's layer when it is rebuilt.

Reviewers got around it with scripts: one rebuilt a branch of synthetic commits, one per pull
request, and set the layers again; another copied read marks from the old commits to the new ones by
commit subject. After forty rebuilds the review held eight thousand marks on commits that no longer
existed, and one bug in the copying showed a reviewer, as new, a diff they had read days before.

## Solution

`layers set` takes a chain: a base and the branches above it in order, each with a title. adiff
stores the names, not the commits, and works the chain out again every time the review is read.
Layer N shows what branch N adds over branch N−1: its diff starts where the two branches last met,
so merge commits inside a branch never show, and a fix to a lower branch that is not merged up yet
does not show reversed in the layer above it. A chain never goes stale: when an agent pushes, the
review reads the new code.

A ranged layer has a [key](CONTEXT.md#layer-key), the name it is known by across rewrites: in a
chain, its branch. Read marks and comments belong to a layer by its key, not by a commit. A file read
in a layer stays read while its version in that layer is the one read; when the branch changes it,
the layer lists it as changed since, from the newest version the reviewer read. A comment written in
a layer stays in that layer through every rewrite, at its lines in that layer's diff now.

A chain may name groups, patterns over file paths such as specs first, then the logic, then the
wiring. Each layer reads its files in group order, and the rail names each group over its files.

## User Stories

1. As a reviewer, I want to name a stack once, as its branches in order, so that I review it
   without rebuilding anything after every pass of fixes.
2. As a reviewer, when an agent rebuilds, amends or merges up the stack, I want every file I read
   to stay read unless its code changed, so that I read only what is new.
3. As a reviewer, when a file I read twice changes a third time, I want to see the diff from the
   second version, so that I never reread a change I already read.
4. As a reviewer, I want a comment I wrote in a pull request's layer to stay in that layer after the
   stack is rebuilt, so that I find it where I left it.
5. As a reviewer, I want each pull request to read its specs first, so that I know what the code
   must do before I read it.
6. As an agent, I want `layers set` to refuse a chain naming a branch that does not exist, naming
   the layer, so that I can fix the chain.

## Implementation Decisions

### Owns

- The chain, how it is set, and how adiff works its layers out on every read.
- The layer key, and how read marks and comments belong to a ranged layer by it.
- Groups in a chain.

### Does not own

- Ranged layers, their diffs, marks, comments and checks (PRD 017). A chain resolves to ranged
  layers, and everything PRD 017 says of a ranged layer holds for a chain's layers.
- Following an anchor between two versions of a file (PRD 002).
- Read marks and progress in files mode (PRD 005).

### Public contract

- **`layers set` takes a chain.** The document is `{"summary"?, "chain": {"base"?, "groups"?,
  "branches": [{"branch", "title", "note"?}]}}`. The base is a branch or commit; without one it is
  the base set with `adiff base set`, else the nearest branch below the first branch, as PRD 017
  picks a stack's bottom. A branch or base that does not resolve is refused as `UnknownRef`, naming
  the layer by its address and title. A chain with no branches, a branch without a name or a title,
  or a group whose `match` is not a regular expression, is refused as `MalformedLayers`. A
  document with both `chain` and `layers` is refused as `MalformedLayers`.
- **A chain is worked out on every read.** Layer N's `ref` is branch N and its `parent` is branch
  N−1, or the base for the first. Its `at` is the commit branch N points at now, and its `from` is
  where branch N and branch N−1 last met (their merge base). `layers show`, `patch show --layer`,
  `file review --layer`, `comment send --layer` and the page all read those commits. `layers show`
  gives `source`: `chain` for a chain, `document` for any other layers.
- **A chain never goes stale while its branches exist.** `stale` is false, `moved` is empty, and
  there is no `advice` to set the layers again. A branch that no longer resolves keeps the commits
  its layer was set at, and `layers show` names that layer under `moved`, with `now` empty, and
  reports the chain `stale`. The layer above a branch that no longer resolves still follows its own
  branch: it starts where that branch met the commit the missing one was set at.
- **A long-running adiff reads a moved branch at its new commit.** `adiff serve` and the terminal
  keep what git can never change (a diff between two fixed objects, the blob a fixed commit holds at a path, where
  two fixed commits meet) and each branch's commit only while its ref files are unchanged, so a
  read after a branch moves answers as a fresh `adiff` would.
- **The page reads a chain again when any of its branches moves.** The page's stream watches every
  branch a layer names, as it watches the head, so a lower branch's new commit redraws the review.
- **A lower branch not merged up yet is named.** When branch N−1 has commits branch N does not,
  `layers show` lists layer N under `behind`, with its `address`, `title`, `ref` and `parent`.
- **Every ranged layer has a key.** `layers show` gives each ranged layer `key`: the `ref` as it was
  written, which in a chain is the branch. A layer's read marks are kept by its key and the file,
  so they hold across rewrites of the branch: a file stays read while its blob in the layer is the
  one marked, or while every block of it was read.
- **A file changed since it was read starts from the newest version read.** Marking a file in a
  layer replaces the layer's mark on it, so the mark holds the version the reviewer read last, and a
  file the layer changed since lists it as `reviewed` in `since`. In a chain the key never changes,
  so the mark is found after any rewrite.
- **A comment belongs to the layer it was written in by key.** `comment send --layer` records the
  layer's key with the comment. `comment list` and `comment take` give it as `layerKey`, beside
  `layerAt`, the commit the layer was at when the comment was written. A thread counts in the layer
  with its key in `layers show`, and the terminal and the page draw it in that layer's diff,
  whatever commit the layer is at now. Its `layerLines` are the lines it was written on, followed to
  the file in that layer now as PRD 002 follows a comment to the head; when those lines changed,
  `layerLines` stay the lines it was written on and the thread is `layerOutdated`. A rewrite that
  moved its file leaves the layer with no file at that path; when git's rename detection pairs the
  version the comment was written on with a file the layer changes now, the thread follows it:
  `layerFile` names that path, `layerLines` are followed into it, the layer's part of that file
  counts the thread, and the terminal and the page draw it in that file's diff. A comment written
  before keys were recorded belongs to the layer at its `layerAt`, as before.
- **Groups order each layer's files.** A group is `{"title", "note"?, "match"}`, `match` a
  regular expression tested against the file's path. A file goes to the first group it matches.
  Each chain layer lists its files group by group, in tree order inside a group, and files
  no group matches last. `layers show` gives each layer `groups`: every group that holds a
  file in it, in order, with `title`, `note` and `files`. The terminal's layers rail and the page's
  rail draw each group's title over its files.

### Deferred decisions

- **Tickets in a chain.** A chain is flat: one layer per branch. Grouping branches under tickets
  waits for a reviewer who asks.
- **A review with no worktree.** A chain is reviewed in the worktree of its top branch; a review
  addressed by repository and branch alone is a PRD of its own.
- **Drawing `behind` in the terminal and the page.** `layers show` reports it; the screens draw it
  once a reviewer asks.

## Testing Decisions

Through the driver: a chain of branches built with commits and merges, a chain set over it, and
assertions on what `layers show`, `patch since --layer`, `comment list` and the screens show.

- A lower branch changes a file and is merged up: the other files stay read, the changed file is
  listed as changed since in its layer, and the layer above reads as before.
- A file read at one version, then at a later one, then changed again: `since` names the later
  version and `patch since --layer` shows only the last change.
- Every branch of a chain rebuilt with the same code: every file read stays read.
- A branch full of merges: its layer lists only what it adds over the branch below.
- A lower branch fixed and not merged up: the layer above does not show the fix reversed, and
  `behind` names it.
- A comment written in a layer stays in that layer after a rebuild, and is `layerOutdated` when its
  lines change.
- A comment written in a layer on a file a rebuild moves to a new path is listed with that path as
  `layerFile` on the lines it was written on, counted on that file's part, and drawn in that file's
  diff in the terminal.
- Groups order each layer's files and `layers show` names them.
- A chain naming a branch that does not exist is refused, naming the layer.

## Out of Scope

- Rebasing, restacking or merging the chain. The agent does that.
- A pull request's remote state per layer.
