## 0.1.0-alpha.214

### Patch Changes

- fix(page): in the layers rail, more context only opens unchanged lines, and the whole file still folds the lines other layers explain.

  <details><summary>What was wrong</summary>

  On a file several layers share, pressing `+` four times, or `F`, reached the whole file, which then
  drew every other layer's changes as if they were the open layer's. The diff on screen became a
  different diff. The page now folds those lines at every context, as the terminal does, and the
  "Other layers" switch is still what shows them.

  </details>
