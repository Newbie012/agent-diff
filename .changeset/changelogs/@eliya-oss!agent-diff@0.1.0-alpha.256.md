## 0.1.0-alpha.256

### Patch Changes

- fix(page): a review of a pull request opens files at once, because reading the pull request again with nothing new no longer sets off another read.

  <details><summary>What was wrong</summary>

  On a branch with a pull request, a file could sit on "Reading" for seconds while nobody was doing anything. Each read of the pull request's remarks rewrote the remarks and the progress even when neither had changed, the page took those writes as a change and read the pull request again, and file reads waited behind that loop.

  </details>
