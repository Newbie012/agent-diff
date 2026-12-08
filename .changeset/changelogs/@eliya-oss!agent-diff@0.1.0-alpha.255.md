## 0.1.0-alpha.255

### Patch Changes

- feat(layers): a layer that holds sublayers can name one pull request's `ref`, and its sublayers then read that pull request in parts, each its own spans of the pull request's diff.

  <details><summary>What it is for</summary>

  A pull request of one commit read as one long diff, because two sublayers of a stack could not share a range: the second one read an empty diff. Now a ticket carries the range and each sublayer slices it by spans. Rows no sublayer names wait in a last "not in any layer" part of the ticket. A comment or a held note stays in the part it was written in, and moves to the part that holds its lines when the parts change. Marking a file read in one part leaves the rows another part holds unread.

  </details>
