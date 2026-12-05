## 0.1.0-alpha.253

### Patch Changes

- fix(diff): a comment stays on its line when the agent rewrites that line, such as a test given a new title.

  <details><summary>What was wrong</summary>

  A comment stayed on an edited line only when the edit changed a few characters. A longer edit, like
  a new test title, sent the comment to "The branch moved past these" and no line in the diff drew
  it. A small edit lost its comment the same way when the agent also changed the line above it.

  </details>
