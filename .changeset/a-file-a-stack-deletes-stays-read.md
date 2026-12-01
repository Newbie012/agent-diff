---
"@eliya-oss/agent-diff": patch
---

fix(marks): a file a stack deletes stays read once marked on the page, and stays read after the stack is rebuilt.

<details><summary>What was wrong</summary>

A deleted file marked read on the page never read as read, and had to be marked again after every rebuild, because its mark held git's zero blob, which adiff compared against no blob at all.

</details>

perf(layers): reading a stack's marks takes 0.9 s, down from 2.9 s, and opening one of its layers 0.4 s, down from 3.0 s, on a stack of 21 pull requests and 215 files.
