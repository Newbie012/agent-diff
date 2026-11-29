## 0.1.0-alpha.216

### Patch Changes

- fix(page): a long name from code, path or link in a layer's note, intro or title wraps inside its box, breaking after a dot or a slash first.

  <details><summary>What was wrong</summary>

  A layer lead such as `(InviteQueue.canResendAfterExpiry).` ran past the layers rail into the
  diff. The same happened to long layer and ticket titles, the code names in an intro or a file's
  note, and an answer's choices. The intro's text ran under its "Got it" column.

  </details>

  fix(page): on a phone, a long branch name ends in an ellipsis instead of pushing the header off the screen.

  <details><summary>What was wrong</summary>

  The branch name widened the file list's header past the screen, so the progress bar, "Next
  unreviewed" and the ⋯ button were out of reach.

  </details>
