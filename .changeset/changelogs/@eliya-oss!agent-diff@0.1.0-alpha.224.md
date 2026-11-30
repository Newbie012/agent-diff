## 0.1.0-alpha.224

### Patch Changes

- fix(review panel): a comment written in a stack's sublayer sits in its usual section and opens on its line in that sublayer's diff, even when a later sublayer rewrote that line. `comment list` gives it that section too, so the page's panel places it there and its threads view counts it once answered.

  <details><summary>What was wrong</summary>

  The panel placed such a comment by the branch's head, where its line no longer exists, so it was
  listed under "The branch moved past these" and opened as a thread with no line. `comment list`
  gave it the same moved-past section, which the page's panel follows.

  </details>

  fix(layers): a sublayer's open count, and its file's count in the rail, include a comment written there on a line a later sublayer rewrote.

  <details><summary>What was wrong</summary>

  `layers show` counted the comment by where it sits at the head, so it was counted in no layer at all.

  </details>

  fix(marks): in the layers rail of a stack, the terminal's and the page's reviewed count count each file once per sublayer, as `review progress` counts the stack.

  <details><summary>What was wrong</summary>

  The page counted the branch's files while a file was marked read per sublayer, so a mark in a
  sublayer did not move the count, and the terminal showed no count at all.

  </details>

  fix(CLI): `draft add` takes `--layer`, so a note held for the author in a stack's sublayer keeps that sublayer's lines, and the terminal and the page pass it.

  <details><summary>What was wrong</summary>

  A held note was read against the branch's diff, so in a sublayer it landed on the wrong lines or
  was refused. `draft send` now posts it where its lines sit at the head, and keeps it held, with
  `NoLineAtHead`, when a later sublayer rewrote them.

  </details>
