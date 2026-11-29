# ADR-009 - The page lives in this repository, with its own toolchain

- **Status:** `accepted`
- **Date:** 2026-11-29
- **PRDs:** [PRD 014](../prd/014-a-second-client.md), [PRD 016](../prd/016-the-page.md)

## Context

The page reads a review through `adiff serve`. It lived in a private repository with no remote,
so every change to a `serve` answer needed a second change somewhere a reviewer of the first could
not see. The page pinned the oldest adiff it would run by hand.

The page is a different kind of program from adiff. adiff is Effect on Node 26 with
`--experimental-ffi`, bundled by rolldown, linted by rules written for it: no comments, sealed
modules, no unit tests. The page is a TanStack Start app on React 19, built by Vite, with its own
oxlint rules for React, Tailwind and shadcn, and comments where its code needs them.

## Decision

The page lives in `web/`, a private pnpm workspace package named `adiff-web`. It keeps its own
toolchain. The repository has one lockfile and one CI workflow.

- adiff's rules stop at `web/`. The root lint ignores it, the root `tsconfig.json` and vitest never
  include it, and the published package's `files` leave it out.
- `web/` has its own `.oxlintrc.json`, `tsconfig.json`, formatter and TypeScript version. `pnpm
  check` at the root runs both toolchains, and CI runs the page's check and build as its own job.
- The page reaches adiff only by starting `adiff serve`. It imports nothing from `src/`, and `src/`
  imports nothing from `web/`.
- The page's direct dependencies are pinned to exact versions, so a lint or build result changes
  only when a pull request changes a version.

## Rationale

One pull request can now change an answer and its reader, and CI fails when the two disagree in a
type. The contract between them stays a process boundary, which is what lets each side keep the
rules that suit it: adiff's style contract ([ADR-005](ADR-005-a-mechanical-style-contract.md))
would reject most of a React codebase, and the page's rules know nothing about Effect.

## Alternatives Considered

- **Keep two repositories and publish the page's repository.** The page gets a remote, and the
  split stays: two pull requests per contract change, and a version pin kept by hand.
- **One toolchain for both.** Rewriting the page to adiff's rules, or loosening adiff's rules to fit
  React, costs months and removes rules that each caught real defects on their own side.
- **A git submodule.** One checkout, still two histories and two pull requests.
- **Share types between `src/` and `web/`.** It would catch a changed answer at compile time, and it
  would tie the page to adiff's source instead of to what `serve` prints. A page running against an
  installed adiff of another version is the normal case, so the page validates each answer when it
  arrives.

## Consequences

- A contributor to adiff installs the page's dependencies too. The lockfile grew by about 5,600
  lines.
- The root lint runs with nested configuration off, or oxlint would load `web/.oxlintrc.json` with
  the root's plugins.
- Two TypeScript versions and two oxlint versions sit in one workspace. Each package resolves its
  own.
- The page's guides stay in `web/`: `web/AGENTS.md` and `web/DESIGN.md`. The root `AGENTS.md` says
  where its rules stop.
- The npm package carries the built page in `dist/web`, so `adiff web` starts it with no checkout.
  The Homebrew install carries it in `libexec/web`, beside the compiled binary, and depends on Node
  to run it: [PRD 016](../prd/016-the-page.md) says how `adiff web` finds it.
- Public text in `web/` is held to the same private-data rules as the rest of the repository.

## Revisit When

- The page needs a type or a rule from `src/`, or `src/` needs one from the page.
- The page's install or build makes adiff's own CI slower than its tests.
- A reviewer wants the page from a release binary with no Homebrew and no Node, which is the
  trigger to carry it inside the binary itself.
- A second client appears that is not the page, and the page's place in this repository starts to
  shape `serve` for one client.
