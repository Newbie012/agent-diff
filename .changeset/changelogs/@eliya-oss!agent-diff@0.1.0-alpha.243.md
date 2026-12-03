## 0.1.0-alpha.243

### Patch Changes

- feat(layers): `layers set` takes a chain of branches over a base, and adiff reads the branches again on every read, so a stack merged up or rebuilt never goes stale, and the page redraws when any of the branches moves.

  feat(layers): a file read or a comment written in a stacked layer belongs to that layer's branch, so a rebuilt stack keeps every file read that did not change, and every comment and held draft in its layer.

  <details><summary>What was wrong</summary>

  Read marks and comments were kept by the commit a layer ended at. A stack rebuilt with new commits showed every file unread, and comments dropped out of their layers.

  </details>

  feat(layers rail): a chain's groups head each layer's files, such as specs first, in the terminal and on the page.
