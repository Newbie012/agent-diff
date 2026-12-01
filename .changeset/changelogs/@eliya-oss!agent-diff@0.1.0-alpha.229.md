## 0.1.0-alpha.229

### Patch Changes

- fix(marks): a file read in a stack stays read after a rebuild that shows it as renamed from another file, or cuts its lines into other blocks.

  <details><summary>What was wrong</summary>

  A file read whole and unchanged by the rebuild came back fully unread when git paired it with a file the same layer removes, because the rename view cut its lines into blocks that matched none of the blocks read.

  </details>
