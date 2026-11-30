## 0.1.0-alpha.222

### Patch Changes

- feat(layers): a comment or a read mark made in one layer of a stack belongs to that pull request, and the agent takes the comment where its lines sit at the head, with the layer's address.

  <details><summary>What each command does in a stack</summary>

  `comment send --layer 1.2` counts its lines in that layer's own diff. `comment take` and
  `comment list` report the comment at the head with `layerAddress`, `layer`, `ticket` and
  `layerAt`, and `layers show` counts its thread in that layer. `file review --layer` marks the file
  at its version in that pull request, and a force-push that changes the file lapses the mark.
  `review progress` adds `stack`, one entry per file per layer.

  </details>

  fix(layers): a stack of branches is reviewed from its bottom, so files mode and the first pull request no longer start at the pull request under the top one.
