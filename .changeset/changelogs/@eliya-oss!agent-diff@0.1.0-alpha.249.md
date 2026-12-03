## 0.1.0-alpha.249

### Patch Changes

- fix(page): hovering a name in a layer of a stack shows its type from the file as that layer shows it, rather than from whatever sits on the same line in the worktree.

  <details><summary>What was wrong</summary>

  The page asked TypeScript about the worktree's file at the hovered line. A lower layer of a stack shows an older version of the file, so the hover answered about another name on that line, or showed nothing.

  </details>
