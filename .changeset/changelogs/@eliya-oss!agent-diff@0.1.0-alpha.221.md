## 0.1.0-alpha.221

### Patch Changes

- feat(layers): a layer may name a `ref` and a `parent`, and then reads its own diff between them, so a stack of pull requests is one layers document and `patch show --layer` answers each pull request's diff.

  <details><summary>What a stack checks</summary>

  `layers set` refuses a document where some layers carry a `ref` and others do not (`MixedLayers`),
  a layer whose `parent` is not the `ref` before it (`StackGap`), and a ref that does not resolve
  (`UnknownRef`), each naming the layer. `layers show` reports `stackEnd` when the last ref stops
  short of the branch head, and `stale` with `moved` once a ref points at another commit.

  </details>
