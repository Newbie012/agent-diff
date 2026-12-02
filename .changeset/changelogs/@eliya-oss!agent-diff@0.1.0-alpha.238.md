## 0.1.0-alpha.238

### Patch Changes

- fix(page): on a phone, Return in a comment or a reply breaks a line, and the send button sends it.

  <details><summary>What was wrong</summary>

  Return sent the comment, so a comment written on a phone could only be one line.

  </details>

  fix(page): a comment or a reply adiff turns down keeps its text in the box, and a phone shows the failure on whichever screen is open.

  <details><summary>What was wrong</summary>

  The box emptied before adiff answered, so a failed send lost what was typed. On a phone the failure showed only over the diff, so a failed reply or "Send 2" on the Review tab showed nothing.

  </details>

  fix(page): on a phone, the picked lines stay in view above the comment card while the keyboard is up, the last line of a file included.

  <details><summary>What was wrong</summary>

  The keyboard or the card covered the line being commented on, and near the end of a file nothing could scroll it back.

  </details>

  fix(page): on a phone, a settled thread's sheet sits above the keyboard while you reply in it.

  fix(page): a cancelled comment's text is dropped, and a draft comes back only on the lines it was written for.

  <details><summary>What was wrong</summary>

  Text from a cancelled comment came back in the box for any other line of the same file.

  </details>

  fix(page): Reword on a held note starts from the note's text.

  fix(page): a comment or an answer shows its single line breaks.

  fix(page): on a phone, a thread's sheet opens at its newest message, and your reply scrolls into view once sent.

  <details><summary>What was wrong</summary>

  The sheet opened at the oldest message, so a new question and its answer buttons started off screen.

  </details>

  fix(page): on a phone, a tap past folded lines selects the tapped line alone, and a toast says to open the fold first.

  <details><summary>What was wrong</summary>

  Tapping line 22, then a line under "Show all 62 lines", picked lines 22 to 92, most of which the reader never saw.

  </details>

  fix(page): on a phone, the comment card takes a second tap on Send while it closes, so that tap picks no line under it.

  fix(page): right after you reply, the thread reads as picked up and offers no Settle.

  <details><summary>What was wrong</summary>

  The sheet still said "Waiting on you" and offered Settle until adiff's answer came back.

  </details>

  fix(page): on a phone, the new-comment card slides away when it closes.
