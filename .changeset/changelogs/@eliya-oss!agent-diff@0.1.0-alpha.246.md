## 0.1.0-alpha.246

### Patch Changes

- fix(page): with the layers rail on a layer that does not hold the open file, the diff shows that file in a layer that does, rather than waiting forever on "Reading …".

  <details><summary>What was wrong</summary>

  The diff read the open file in whichever layer the rail's cursor was on. A cursor resting on another layer's title, or a file a stack rewrite moved to another layer, asked that layer for rows it does not have, and nothing ever read them.

  </details>
