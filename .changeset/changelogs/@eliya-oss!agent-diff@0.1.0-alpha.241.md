## 0.1.0-alpha.241

### Patch Changes

- fix(page): the page refuses an adiff older than 0.1.0-alpha.237 and names the one it found.

  <details><summary>What was wrong</summary>

  The page now sends a comment with its review's base and searches only the files a branch changes.
  An older adiff refuses both, so started with one, a comment on a review with its own base and every
  search failed with an error about an unknown option.

  </details>
