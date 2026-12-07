---
"@eliya-oss/agent-diff": patch
---

perf(page): typing in a comment box on a large file takes about half the time per key it did.

<details><summary>What was slow</summary>

Each key resized the box by hand, which made the browser lay out the whole diff around it twice. The box now grows with its text through CSS, so the diff is laid out again only when the box changes height. On a 1,047-line file with the CPU slowed 20 times, a key took 88ms instead of 168ms.

</details>
