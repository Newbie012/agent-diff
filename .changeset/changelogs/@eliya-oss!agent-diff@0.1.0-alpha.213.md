## 0.1.0-alpha.213

### Patch Changes

- fix(page): a request the browser closes logs nothing, and a closed review stops watching the branch.

  <details><summary>What was wrong</summary>

  The log of `adiff web` filled with `Error: aborted` as unhandled 500s whenever the browser
  navigated or reloaded, and with `Invalid state: Controller is already closed` once a review's live
  updates had closed. The page kept polling and watching for every review closed since it started.

  </details>

  fix(page): a headless agent no longer waits on oh-my-zsh asking whether to update.
