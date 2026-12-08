## 0.1.0-alpha.257

### Patch Changes

- fix(page): a review no longer hangs on "Reading …" when six other review tabs are left in the background.

  <details><summary>What held it up</summary>

  Every review tab kept its live update stream open, and a browser allows only six connections to one host over plain HTTP. Six background tabs took all six, so a new tab's reads waited until one closed. A tab hidden for 10 seconds now closes its stream and opens it again when shown, reading the review anew.

  </details>
