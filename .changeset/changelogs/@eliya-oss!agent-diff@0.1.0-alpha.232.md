## 0.1.0-alpha.232

### Patch Changes

- fix(page): blocks already read in a stack keep their syntax colours, drawn at lower opacity, and a switch or `Q` turns that off so the diff reads as on GitHub.

  <details><summary>What was wrong</summary>

  A partly read file drew its read blocks grey with no syntax colours, even in the full diff, so code that moved, or the context around new lines, was hard to read.

  </details>
