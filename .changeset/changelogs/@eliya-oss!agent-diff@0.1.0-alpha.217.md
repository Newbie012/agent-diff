## 0.1.0-alpha.217

### Patch Changes

- feat(page): the Homebrew install carries the review page, so `adiff web` starts it with no npm install.

  <details><summary>What was wrong</summary>

  On an adiff installed with Homebrew, `adiff web` refused with `PageNotShipped` and sent you to
  install adiff a second time with npm.

  </details>
