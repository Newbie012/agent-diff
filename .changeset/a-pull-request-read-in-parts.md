---
"@eliya-oss/agent-diff": patch
---

feat(layers): a layer that holds sublayers can name one pull request's `ref`, and its sublayers then read that pull request in parts, each its own spans of the pull request's diff.

<details><summary>What it is for</summary>

A pull request of one commit read as one long diff, because two sublayers of a stack could not share a range: the second one read an empty diff. Now a ticket carries the range, each sublayer slices it by spans, and comments, held notes and read marks made in a sublayer stay with it.

</details>
