## 0.1.0-alpha.236

### Patch Changes

- fix(page): on a phone the Review tab's thread sheet offers Go to line, as a tap on its file name, and a round Remove.

  fix(page): on a phone a tap on a settled line's number picks the line to comment on, and the `✓` beside it opens the settled threads.

  <details><summary>What was wrong</summary>

  The line number opened the settled threads, so a line with a settled thread could not be picked
  for a new comment.

  </details>

  fix(page): on a phone the settled threads' sheet has a grabber, a round close and 44px Reply and Reopen buttons, and a toast moves to the top while a sheet is open.

  <details><summary>What was wrong</summary>

  The "Settled / Undo" toast sat over the sheet's text.

  </details>

  fix(page): a sheet swiped down while the page redraws follows the finger and closes.

  <details><summary>What was wrong</summary>

  A redraw mid-drag, as when an agent edits the branch, left the sheet stuck partway down until it
  was closed with ✕.

  </details>

  fix(page): Tab past a sheet's last control goes back to its first, never to the page behind.

  feat(page): each Review entry with unread messages shows an "N new" chip, and the empty Review tab says how to comment by touch on a phone.
