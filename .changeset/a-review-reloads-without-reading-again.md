---
"@eliya-oss/agent-diff": patch
---

perf(page): reloading a review nothing changed in draws its outline at once, rather than after a second read of the whole branch.

<details><summary>What was slow</summary>

Every page load asked for a fresh outline, and the server read the whole branch again unless its last read had ended under 2 seconds before, even when nothing had moved. On a large branch that read took 5 to 17 seconds and held up the rest of the page's requests.

</details>
