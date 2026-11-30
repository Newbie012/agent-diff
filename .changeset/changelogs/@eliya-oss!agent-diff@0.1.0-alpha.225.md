## 0.1.0-alpha.225

### Patch Changes

- fix(page): an open review notices when its branch or base moved, even if the live updates missed it, and redraws the diff.

  <details><summary>What was wrong</summary>

  After an agent rewrote a stack of branches, an open tab could keep showing the old diff, with the
  agent's new answer in its thread, until it was reloaded. The page now also notices when the base
  branch moves, checks the branch and base itself every 30 seconds and when the tab is shown again,
  and a file whose new lines have not loaded yet says "Reading the new version…" in its header.

  </details>
