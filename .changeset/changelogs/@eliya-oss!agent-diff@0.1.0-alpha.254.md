## 0.1.0-alpha.254

### Patch Changes

- perf(page): typing in a comment box on a large file takes about half the time per key it did.

  <details><summary>What was slow</summary>

  Each key resized the box by hand, which made the browser lay out the whole diff around it twice. The box now grows with its text through CSS, so the diff is laid out again only when the box changes height. On a 1,047-line file with the CPU slowed 20 times, a key took 88ms instead of 168ms.

  </details>

- fix(page): a reply's box closes as the reply shows, and opens again with its text when adiff turns the reply down.

  <details><summary>What was wrong</summary>

  The box stayed open, holding the text just sent, for the second or two adiff took to answer, under the reply already drawn above it.

  </details>

- perf(page): reloading a review nothing changed in draws its outline at once, rather than after a second read of the whole branch.

  <details><summary>What was slow</summary>

  Every page load asked for a fresh outline, and the server read the whole branch again unless its last read had ended under 2 seconds before, even when nothing had moved. On a large branch that read took 5 to 17 seconds and held up the rest of the page's requests.

  </details>
