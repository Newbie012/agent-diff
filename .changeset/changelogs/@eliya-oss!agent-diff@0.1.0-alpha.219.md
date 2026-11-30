## 0.1.0-alpha.219

### Patch Changes

- perf(page): a review the page has not read yet opens in about 2.7s, down from about 5.4s, on a 137-file branch.

  <details><summary>What was slow</summary>

  Opening a review read the whole branch twice, one read after the other, and the page also ran git
  with everything else on hold every time a listening agent looked for comments.

  </details>
