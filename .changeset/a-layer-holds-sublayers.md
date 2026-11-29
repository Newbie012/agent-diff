---
"@eliya-oss/agent-diff": patch
---

feat(layers): a layer holds two or more sublayers, numbered 2.1 and 2.2, so one big ticket reads as several parts of pull-request size.

<details><summary>What an agent and a client get</summary>

In the document a layer carries `layers` where it carried `spans`. `layers set` and `layers show`
list the sublayers in reading order, each with its `address`, and a `tickets` list with each
ticket's files, lines and sublayers done. `file review --layer 2.2` marks a file in one sublayer,
and `comment take` names the sublayer, its address and its ticket.

</details>
