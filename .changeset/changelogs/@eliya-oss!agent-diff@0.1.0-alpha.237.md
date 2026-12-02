## 0.1.0-alpha.237

### Patch Changes

- feat(CLI): `branch search --changed` answers only the matches in the files the branch changes.

  fix(page): a search match closes the search sheet and opens its file at the matched line.

  <details><summary>What was wrong</summary>

  The file opened at its top, and the search sheet stayed over it until ✕ closed it.

  </details>

  fix(page): search lists only the files the branch changes, so every match opens a file of the review.

  <details><summary>What was wrong</summary>

  Search listed files the branch never touched, and tapping one showed "No file selected".

  </details>

  fix(page): "Next unreviewed" on a phone counts from the selected file, so a fresh review starts at its first file and the last file left is still offered.

  <details><summary>What was wrong</summary>

  The link skipped the selected file: a fresh review opened its second file, and with only the open file left unreviewed the link was gone.

  </details>

  fix(page): a file opened again in the same visit opens where the reader left it.

  <details><summary>What was wrong</summary>

  Previous file, then Next file, opened the file at its top again.

  </details>

  fix(page): back on a phone's file list, the list scrolls to the file that was open.

  <details><summary>What was wrong</summary>

  After paging through files on the diff, the list stayed where it was, with the open file off screen.

  </details>

  fix(page): the phone's ⋯ sheet offers Reviewed only over an open file.

  <details><summary>What was wrong</summary>

  On the file list, ⋯ → Reviewed marked a file that was not on screen, then named a layer in a toast.

  </details>
