## 0.1.0-alpha.230

### Patch Changes

- fix(marks): a file a stack deletes stays read once marked on the page, and stays read after the stack is rebuilt.

  <details><summary>What was wrong</summary>

  A deleted file marked read on the page never read as read, and had to be marked again after every rebuild, because its mark held git's zero blob, which adiff compared against no blob at all.

  </details>

  perf(layers): reading a stack's marks takes 0.9 s, down from 2.9 s, and opening one of its layers 0.4 s, down from 3.0 s, on a stack of 21 pull requests and 215 files.

- fix(page): a file read before in a stack shows the "Since review / Full diff" switch under the layer's bar, and a partly read one opens on its full diff.

  <details><summary>What was wrong</summary>

  In a stacked layer, a file read before opened on the change since the version read, with no switch to see the layer's own diff of it, because the layer's bar took the switch's place.

  </details>
