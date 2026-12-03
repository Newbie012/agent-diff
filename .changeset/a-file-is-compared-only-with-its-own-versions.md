---
"@eliya-oss/agent-diff": patch
---

fix(layers): a partly read file is no longer listed as changed since read from another file that happens to share one of its blocks, such as a closing `});`. A version read counts only when git's rename detection pairs it with the file.
