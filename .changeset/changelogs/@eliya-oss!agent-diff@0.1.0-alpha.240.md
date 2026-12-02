## 0.1.0-alpha.240

### Patch Changes

- fix(page): on a phone, back closes the open sheet or returns from a file's diff to the list, and forward opens it again.

  <details><summary>What was wrong</summary>

  Opening a file, switching to the Review tab or opening a sheet added no history entry, so browser
  back, Android's back gesture and Safari's edge swipe left the review altogether.

  </details>
