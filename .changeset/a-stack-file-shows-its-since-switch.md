---
"@eliya-oss/agent-diff": patch
---

fix(page): a file read before in a stack shows the "Since review / Full diff" switch under the layer's bar, and a partly read one opens on its full diff.

<details><summary>What was wrong</summary>

In a stacked layer, a file read before opened on the change since the version read, with no switch to see the layer's own diff of it, because the layer's bar took the switch's place.

</details>
