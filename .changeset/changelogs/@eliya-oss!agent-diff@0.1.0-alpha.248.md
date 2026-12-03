## 0.1.0-alpha.248

### Patch Changes

- fix(page): a partly read file whose only changes since it was read are renames or imports is labelled `renamed` or `imports` in the layers rail, as in the terminal, and opens on the change since read rather than its whole diff.

  <details><summary>What was wrong</summary>

  A stack rebuilt with one name changed throughout left every such file labelled "2 new" and opened it on its full layer diff, so a reviewer re-read code they had already read to find the renamed names.

  </details>
