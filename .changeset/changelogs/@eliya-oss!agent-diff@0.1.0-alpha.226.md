## 0.1.0-alpha.226

### Patch Changes

- feat(marks): a file read in a stack stays read after the stack is rebuilt, when its changed lines are ones already read, even in another folder or commit.

  <details><summary>What was wrong</summary>

  A read mark in a stack was kept per commit, path and file content. Rebuilding the stack rewrote every commit, so every mark lapsed, and a file moved to another folder lost its mark outright. Now a mark also keeps the text of each changed block it covered, and `layers show` lists a file with some blocks already read under `partly`, with how many are read. Marks made by an older adiff are carried over the first time the review is read.

  </details>
