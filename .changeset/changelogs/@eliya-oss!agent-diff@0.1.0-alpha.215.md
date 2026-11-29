## 0.1.0-alpha.215

### Patch Changes

- fix(page): a code block in a comment or an answer scrolls sideways on its own, and the words around it wrap to the thread's width.

  <details><summary>What was wrong</summary>

  An answer with a long line of code was cut off at the thread's right edge with no way to scroll to
  the rest, and the paragraphs of the same message ran past that edge mid-word. A long link in a
  comment was cut off the same way in the review panel and on the phone's thread card.

  </details>
