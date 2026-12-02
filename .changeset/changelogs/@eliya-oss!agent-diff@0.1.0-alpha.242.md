## 0.1.0-alpha.242

### Patch Changes

- fix(page): with wrap on, long lines wrap to the diff's width, on a phone and on a laptop.

  <details><summary>What was wrong</summary>

  Every line ran off the right edge whatever the wrap switch said, so a phone, which opens wrapped, showed prose and long strings one screen wide at a time.

  </details>

  fix(page): the phone's bar and sheets are frosted in Chrome and on Android, as in Safari.

  <details><summary>What was wrong</summary>

  Outside Safari the bar and sheets had no blur, so code read straight through them.

  </details>

  perf(page): scrolling a long file with its scope pinned runs at full frame rate, 1 or 2 long tasks where it had 34, on a 4×-slowed Pixel 7.

  <details><summary>What was wrong</summary>

  The pinned scope measured every row of the file each time the rows changed size, which kept happening as the page drew the rows further down, so scrolling stuttered.

  </details>

  fix(page): an edit above the part of a file you are reading leaves the lines you are reading where they were.

  <details><summary>What was wrong</summary>

  An agent's edit near the top of a file moved the view down by the lines it added, most of all in Safari.

  </details>

  fix(page): code scrolled sideways under the line numbers no longer shows through thin seams between them on Android.
