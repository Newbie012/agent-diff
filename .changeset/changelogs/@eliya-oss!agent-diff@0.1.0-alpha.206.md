## 0.1.0-alpha.206

### Patch Changes

- feat(comment delivery): one `comment take --wait` listens per worktree, and starting a second one ends the first with `"replaced": true` and no comments.

  <details><summary>What this changes for an agent</summary>

  An agent that lost track of a background wait armed another, and both woke on the same comment. The
  newer wait now takes over. The older one exits 0 with an empty `comments` array and
  `"replaced": true`, so its owner knows to leave it ended. A take with no `--wait` leaves the
  listening wait running.

  </details>

  breaking(comment delivery): `comment take --wait` hands over only comments this review has not handed over before, and `--new` is retired.

  <details><summary>What to change</summary>

  A wait used to end at once on a comment the agent already held unless it was given `--new`. Every
  wait now wakes only for a new comment, a reply, or a comment the reviewer reopened or restored. Drop
  `--new` from the command line. Beside `--wait` it still works and changes nothing, so a wait armed
  from an older skill keeps listening; on a take with no `--wait` it is refused with exit 2. A take
  with no `--wait` still collects every comment owed an answer.

  </details>
