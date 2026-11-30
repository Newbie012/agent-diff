---
"@eliya-oss/agent-diff": patch
---

feat(layers rail): a stack reads in the terminal, each sublayer opening on its own diff with its commits named, while `s` still shows the branch's whole diff.

<details><summary>What the terminal shows for a stack</summary>

The rail lists each sublayer's own files and names its commits under its title, so a file two pull
requests change sits under both and reads whole in each. The head of the rail says when a layer's
ref moved, or when the stack stops before the branch's head. A comment written on a sublayer's diff
is sent with that sublayer, shows on that sublayer's diff only, and `m` marks the file read in that
sublayer only.

</details>
