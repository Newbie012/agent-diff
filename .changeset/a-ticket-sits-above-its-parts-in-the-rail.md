---
"@eliya-oss/agent-diff": patch
---

feat(layers rail): a ticket is a row of its own with its parts numbered 2.1 and 2.2 under it, and the header, the folded runs and the read message name each part by its address.

<details><summary>What a reviewer sees</summary>

The ticket's row counts its files, its lines and how many parts are read, as `1/3 parts`, and
takes the check once every part is read. The closing key folds a part, then its ticket. The header
reads `layer 2 of 4 · part 2 of 3  3 of 7 in layer 2.2`, and marking the last file of a part reads
`Layer 2.2 read · next 2.3 …`. The branch list counts a ticket as one layer.

</details>
