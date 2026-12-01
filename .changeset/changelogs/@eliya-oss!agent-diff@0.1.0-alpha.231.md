## 0.1.0-alpha.231

### Patch Changes

- fix(marks): a read mark written into a stack's store after adiff first read it, or on a section whose first commit deleted the file, reads that file after a rebuild.

  <details><summary>What was wrong</summary>

  adiff turned a stack's older marks into read lines only the first time it read them, so a mark a script wrote afterwards never counted, and a deleted file in a section of several commits read as unread because adiff looked for it one commit too late.

  </details>
