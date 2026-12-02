## 0.1.0-alpha.235

### Patch Changes

- fix(comment delivery): a comment sent on a review with its own base lands on the diff the reviewer reads.

  <details><summary>What was wrong</summary>

  On a page opened with a base, such as `&base=HEAD~13`, a comment on a file only that base brings
  into the diff failed with "The error lists the files this branch changed". `comment send` and
  `draft add` now take `--base`, and the page passes it. A failed write on the page now says why in
  a reviewer's words.

  </details>

  fix(CLI): a base such as `HEAD~3` counts back from the branch under review, not from the repository's main checkout.

  <details><summary>What was wrong</summary>

  A review addressed by its repository read `HEAD~13` from whatever the main checkout had out, so the
  page listed 88 files where the branch's own last 13 commits changed 71.

  </details>
