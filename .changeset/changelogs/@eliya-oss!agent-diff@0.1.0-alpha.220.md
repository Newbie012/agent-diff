## 0.1.0-alpha.220

### Patch Changes

- fix(layers): a layer holds the lines deleted inside the code it spans, and a span with `"side": "old"` claims removed lines by their old numbers.

  <details><summary>What was wrong</summary>

  A removed line was matched by its old line number against spans written in new line numbers, so a
  deletion showed up in whichever layer happened to own those numbers in the new file, and a layer
  claiming old lines also took another layer's added lines at the same numbers. `uncovered` now names
  each unclaimed removed line by its old line number with `"side": "old"`.

  </details>
